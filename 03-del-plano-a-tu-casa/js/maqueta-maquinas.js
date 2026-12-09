/* Aquareforma — Propuesta 3 · máquinas y figura de escala de la obra (módulo ES que importa js/maqueta-obra.js)

   Los «agentes» de la obra: pocos polígonos (cajas, cilindros y cápsulas con color de vértice), pero con
   sombra propia y movidos por la misma línea de tiempo que el resto (el scroll), así que en reposo no gastan.
   - Miniexcavadora de cadenas (≈ 2,5 t) al borde del vaso: cava al ritmo de la excavación (v.excav, nueve
     ciclos de cavar, levantar, girar, vaciar en el montón y volver; el cazo llega al fondo que hay en cada
     momento), entra con la fase y se va con la ferralla (v.maquina).
   - Camión grúa autocargante al este de la casa: despliega la pluma (v.grua) y baja los dos palés de ladrillo
     a la terraza, uno detrás de otro, colgados del gancho con cuatro eslingas; la pluma gira en arco (v.pales).
   - Figura de escala blanca y sin cara, como las de las maquetas de arquitectura (no es nadie: ni Diego ni su
     equipo), que sujeta la lanza del gunitado dentro del vaso y apunta al punto de impacto.
   Código propio: cinemática directa por jerarquía de grupos y una inversa de dos tramos (ley del coseno). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sat = (x) => clamp(x, 0, 1);
const lerp = (a, b, k) => a + (b - a) * k;
const suave = (x) => { const t = sat(x); return t * t * (3 - 2 * t); };

// Piezas con color de vértice (todas indexadas, para fundirlas en una sola malla por grupo móvil)
function pieza(g, color) {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
const caja = (sx, sy, sz, x, y, z, c) => pieza(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), c);
const rueda = (r, w, x, y, z, c, lados = 14) => pieza(new THREE.CylinderGeometry(r, r, w, lados).rotateX(Math.PI / 2).translate(x, y, z), c);
const cil = (r0, r1, h, x, y, z, c, lados = 12) => pieza(new THREE.CylinderGeometry(r0, r1, h, lados).translate(x, y, z), c);
const unir = (ps) => mergeGeometries(ps, false);

const AMARILLO = '#d6a019', AMARILLO_OSC = '#b98a16', GRIS_OSC = '#2d3033', GOMA = '#1b1c1d', GRIS = '#7a7f83', CRISTAL = '#1e2529';
const BLANCO = '#e4e7e7', GRUA = '#c0502d', CAJA = '#58656d', ESLINGA = '#d9a32a';

/* datos: { std (material de obra con sus planos de recorte), pisc, fondo(x), monton: [x, y, z], pales: [{ x, y, z, giro }],
            alturaCarga(i) → alto del palé con su pila, movil } */
export function crearMaquinas(d) {
  const { std, pisc } = d;
  const { PX0, PX1, PZ0, PZ1 } = pisc;
  const grupo = new THREE.Group();
  const ocultos = [];
  const mat = std({ color: '#ffffff', vertexColors: true, roughness: 0.55, metalness: 0.12 });
  const conSombra = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };

  /* ───────── Miniexcavadora ───────── (marco propio: +x hacia el brazo, y arriba) */
  const exc = (() => {
    const base = new THREE.Group();
    const tren = unir([
      caja(1.5, 0.3, 0.3, 0, 0.17, 0.5, GOMA), caja(1.5, 0.3, 0.3, 0, 0.17, -0.5, GOMA),
      rueda(0.15, 0.3, 0.75, 0.17, 0.5, GOMA), rueda(0.15, 0.3, -0.75, 0.17, 0.5, GOMA),
      rueda(0.15, 0.3, 0.75, 0.17, -0.5, GOMA), rueda(0.15, 0.3, -0.75, 0.17, -0.5, GOMA),
      caja(1.1, 0.16, 0.72, 0, 0.3, 0, GRIS_OSC),
      caja(0.07, 0.3, 1.32, 0.98, 0.2, 0, AMARILLO), caja(0.42, 0.07, 0.07, 0.76, 0.28, 0.36, AMARILLO), caja(0.42, 0.07, 0.07, 0.76, 0.28, -0.36, AMARILLO)
    ]);
    const torre = new THREE.Group(); torre.position.y = 0.38;
    const sup = unir([
      cil(0.4, 0.4, 0.08, 0, 0.04, 0, GRIS_OSC, 20),
      caja(1.05, 0.48, 1.04, -0.12, 0.32, 0, AMARILLO), caja(0.3, 0.5, 1.0, -0.62, 0.33, 0, AMARILLO_OSC),
      caja(0.74, 0.07, 0.66, 0.02, 0.6, 0.17, GRIS_OSC),
      caja(0.05, 0.9, 0.05, 0.37, 1.07, 0.48, GRIS_OSC), caja(0.05, 0.9, 0.05, 0.37, 1.07, -0.14, GRIS_OSC),
      caja(0.05, 0.9, 0.05, -0.33, 1.07, 0.48, GRIS_OSC), caja(0.05, 0.9, 0.05, -0.33, 1.07, -0.14, GRIS_OSC),
      caja(0.02, 0.8, 0.58, 0.37, 1.05, 0.17, CRISTAL), caja(0.66, 0.78, 0.02, 0.02, 1.05, 0.48, CRISTAL),
      caja(0.66, 0.78, 0.02, 0.02, 1.05, -0.14, CRISTAL), caja(0.02, 0.8, 0.58, -0.33, 1.05, 0.17, CRISTAL),
      caja(0.8, 0.06, 0.72, 0.02, 1.53, 0.17, AMARILLO), caja(0.24, 0.34, 0.26, 0.5, 0.36, -0.28, AMARILLO)
    ]);
    torre.add(new THREE.Mesh(sup, mat));
    const pluma = new THREE.Group(); pluma.position.set(0.55, 0.42, -0.28); torre.add(pluma);
    pluma.add(new THREE.Mesh(unir([caja(2.0, 0.2, 0.15, 1.0, 0, 0, AMARILLO), caja(1.2, 0.07, 0.07, 0.7, -0.15, 0, GRIS)]), mat));
    const balancin = new THREE.Group(); balancin.position.x = 2.0; pluma.add(balancin);
    balancin.add(new THREE.Mesh(unir([caja(1.25, 0.14, 0.12, 0.62, 0, 0, AMARILLO), caja(0.8, 0.06, 0.06, 0.48, 0.11, 0, GRIS)]), mat));
    const cazo = new THREE.Group(); cazo.position.x = 1.25; balancin.add(cazo);
    cazo.add(new THREE.Mesh(unir([caja(0.36, 0.26, 0.46, 0.2, -0.05, 0, GRIS_OSC), caja(0.07, 0.05, 0.46, 0.4, -0.17, 0, GRIS)]), mat));
    const carga = new THREE.Mesh(caja(0.3, 0.13, 0.4, 0.19, 0.11, 0, '#5b4635'), mat);
    cazo.add(carga);
    base.add(new THREE.Mesh(tren, mat), torre);
    base.visible = false;
    return { base, torre, pluma, balancin, cazo, carga };
  })();
  grupo.add(conSombra(exc.base)); ocultos.push(exc.base);
  // Al norte del vaso, junto a su extremo este y mirando al sur (al vaso): la cámara de la excavación la ve de
  // costado, con el brazo dentro del hueco; vacía girando unos 45° hacia el montón, al sureste
  const EXC = new V3(PX1 - 0.5, 0, PZ0 - 1.95), GIRO_EXC = -Math.PI / 2;
  const aLocal = (dx, dz, th) => [dx * Math.cos(th) - dz * Math.sin(th), dx * Math.sin(th) + dz * Math.cos(th)];   // mundo → marco girado th
  const dumpYaw = (() => { const [x, z] = aLocal(d.monton[0] - 2.0 - EXC.x, d.monton[2] - 1.0 - EXC.z, GIRO_EXC); return Math.atan2(-z, x); })();
  // Poses [giro, pluma, balancín, cazo] (rad; el balancín y el cazo, relativos)
  const POSE = {
    viaje: [0, 0.65, -2.2, -1.7],
    alcance: (b) => [0, b, -1.0, 0.45], cavado: (b) => [0, b - 0.12, -1.95, -1.45],
    arriba: [0, 0.55, -1.75, -1.5], gira: [dumpYaw, 0.55, -1.4, -1.5], vacia: [dumpYaw, 0.45, -1.0, 0.5]
  };
  const mezcla = (A, B, k) => A.map((a, i) => lerp(a, B[i], suave(k)));
  function poseExc(excav) {
    const h = Math.min(2.35 * excav, 2.04), b = lerp(0.1, -0.68, h / 2.1);
    const f = (excav * 9) % 1;   // nueve paladas en toda la excavación
    if (f < 0.3) return [mezcla(POSE.alcance(b), POSE.cavado(b), f / 0.3), false];
    if (f < 0.45) return [mezcla(POSE.cavado(b), POSE.arriba, (f - 0.3) / 0.15), true];
    if (f < 0.6) return [mezcla(POSE.arriba, POSE.gira, (f - 0.45) / 0.15), true];
    if (f < 0.7) return [mezcla(POSE.gira, POSE.vacia, (f - 0.6) / 0.1), f < 0.64];
    return [mezcla(POSE.vacia, POSE.alcance(b), (f - 0.7) / 0.3), false];
  }

  /* ───────── Camión grúa ───────── (marco propio: +x hacia la cabina) */
  const CAM = { x: 7.2, z: -2.0, giro: Math.PI / 2 };   // a lo largo de z, con la cabina al norte
  const deCamion = (x, y, z) => new V3(CAM.x + z, y, CAM.z - x);   // (giro de 90°: x' = z, z' = −x)
  const grua = (() => {
    const camion = new THREE.Mesh(unir([
      caja(6.4, 0.28, 0.9, -0.2, 0.78, 0, GRIS_OSC),
      ...[2.55, -1.5, -2.6].flatMap((x) => [rueda(0.48, 0.34, x, 0.48, 0.98, GOMA, 16), rueda(0.48, 0.34, x, 0.48, -0.98, GOMA, 16)]),
      caja(1.45, 1.55, 2.4, 2.75, 1.78, 0, BLANCO), caja(0.04, 0.72, 2.16, 3.48, 2.1, 0, CRISTAL),
      caja(0.9, 0.6, 0.04, 2.8, 2.15, 1.2, CRISTAL), caja(0.9, 0.6, 0.04, 2.8, 2.15, -1.2, CRISTAL), caja(0.3, 0.2, 2.2, 3.5, 1.1, 0, GRIS_OSC),
      caja(4.3, 0.12, 2.4, -0.95, 1.0, 0, CAJA), caja(4.3, 0.42, 0.06, -0.95, 1.27, 1.17, CAJA), caja(4.3, 0.42, 0.06, -0.95, 1.27, -1.17, CAJA),
      caja(0.06, 0.42, 2.4, -3.08, 1.27, 0, CAJA),
      caja(0.7, 0.9, 1.3, 1.6, 1.38, 0, GRUA), caja(0.24, 0.22, 4.4, 1.6, 0.95, 0, GRUA),
      caja(0.18, 0.95, 0.18, 1.6, 0.5, 2.1, GRUA), caja(0.18, 0.95, 0.18, 1.6, 0.5, -2.1, GRUA),
      caja(0.46, 0.05, 0.46, 1.6, 0.025, 2.1, GRIS_OSC), caja(0.46, 0.05, 0.46, 1.6, 0.025, -2.1, GRIS_OSC)
    ]), mat);
    camion.position.set(CAM.x, 0, CAM.z); camion.rotation.y = CAM.giro;
    const col = new THREE.Group(); col.position.copy(deCamion(1.6, 1.83, 0));
    col.add(new THREE.Mesh(cil(0.2, 0.26, 1.3, 0, 0.65, 0, GRUA, 14), mat));
    const L1 = 4.2, L2 = 4.8;
    const b1 = new THREE.Group(); b1.position.y = 1.3; col.add(b1);
    b1.add(new THREE.Mesh(unir([caja(L1, 0.3, 0.26, L1 / 2, 0, 0, GRUA), caja(1.6, 0.09, 0.09, 0.9, -0.2, 0, GRIS)]), mat));
    const b2 = new THREE.Group(); b2.position.x = L1; b1.add(b2);
    b2.add(new THREE.Mesh(unir([caja(L2 * 0.55, 0.24, 0.2, L2 * 0.275, 0, 0, GRUA), caja(L2 * 0.47, 0.17, 0.14, L2 * 0.765, 0, 0, '#a9adb0'),
      caja(0.18, 0.22, 0.16, L2, -0.06, 0, GRIS_OSC)]), mat));
    const gancho = new THREE.Mesh(unir([caja(0.17, 0.26, 0.13, 0, -0.13, 0, '#e3b51f'), caja(0.05, 0.14, 0.05, 0, -0.33, 0, GRIS_OSC)]), mat);
    // cable y cuatro eslingas: barras instanciadas (cilindro unidad a lo largo de +Y)
    const cuerdas = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0), std({ color: ESLINGA, roughness: 0.7 }), 5);
    const g = new THREE.Group(); g.add(camion, col, gancho, cuerdas);
    g.visible = false;
    return { g, col, b1, b2, gancho, cuerdas, L1, L2, base: col.position.clone().add(new V3(0, 1.3, 0)) };
  })();
  grupo.add(conSombra(grua.g)); ocultos.push(grua.g);
  grua.cuerdas.setColorAt(0, new THREE.Color('#2a2c2e'));   // el cable, de acero oscuro
  for (let i = 1; i < 5; i++) grua.cuerdas.setColorAt(i, new THREE.Color(ESLINGA));

  // Palés: del camión (dos en la plataforma) a la terraza. Trayecto: sube, gira en arco alrededor de la grúa y baja.
  const pales = d.pales || [];
  const enCamion = [deCamion(-1.7, 1.06, 0.55), deCamion(-1.7, 1.06, -0.55)];
  const Y_VUELO = 5.4;   // altura del palé en el giro (pasa por encima de la terraza y de los pilares)
  const polar = (p) => ({ a: Math.atan2(p.z - grua.base.z, p.x - grua.base.x), r: Math.hypot(p.x - grua.base.x, p.z - grua.base.z) });
  function enArco(A, B, k) {
    const pa = polar(A), pb = polar(B);
    let da = pb.a - pa.a; da = ((da + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    const a = pa.a + da * k, r = lerp(pa.r, pb.r, k);
    return new V3(grua.base.x + Math.cos(a) * r, 0, grua.base.z + Math.sin(a) * r);
  }
  /** Posición (centro de la base) y giro de cada palé para v.pales; colgado: si va en el gancho. */
  function posPale(i, vp) {
    const p = pales[i], S = enCamion[i] || enCamion[0], D = new V3(p.x, p.y, p.z);
    const u = i === 0 ? sat(vp / 0.45) : sat((vp - 0.55) / 0.45);
    if (u <= 0) return { pos: S.clone(), giro: CAM.giro + Math.PI / 2, colgado: false };
    if (u >= 1) return { pos: D, giro: p.giro || 0, colgado: false };
    const k1 = suave(u / 0.22), k2 = suave((u - 0.22) / 0.48), k3 = suave((u - 0.7) / 0.3);
    const xz = enArco(S, D, k2);
    const y = u < 0.7 ? lerp(S.y, Y_VUELO, k1) : lerp(Y_VUELO, D.y, k3);
    return { pos: new V3(xz.x, y, xz.z), giro: lerp(CAM.giro + Math.PI / 2, p.giro || 0, k2), colgado: true };
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(), _d = new V3(), _y = new V3(0, 1, 0), _h = new V3();
  function barra(im, i, A, B, r) {
    _d.copy(B).sub(A); const L = _d.length();
    _q.setFromUnitVectors(_y, _d.multiplyScalar(1 / Math.max(L, 1e-6)));
    im.setMatrixAt(i, _m.compose(A, _q, _s.set(r, L, r)));
  }
  const cero = new THREE.Matrix4().makeScale(0, 0, 0);
  // Pluma por cinemática inversa de dos tramos hasta la punta T (codo arriba); plegada con k = 0
  function apuntar(T, k) {
    const B = grua.base, dx = T.x - B.x, dz = T.z - B.z, h = Math.hypot(dx, dz), dv = T.y - B.y;
    const { L1, L2 } = grua;
    const D = clamp(Math.hypot(h, dv), Math.abs(L1 - L2) + 0.05, L1 + L2 - 0.02);
    const a1 = Math.atan2(dv, h) + Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    const rel = -(Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1)));
    const giroIK = Math.atan2(-dz, dx), giroPl = CAM.giro - Math.PI;   // plegada, hacia la plataforma
    let dg = giroIK - giroPl; dg = ((dg + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    grua.col.rotation.y = giroPl + dg * k;
    grua.b1.rotation.z = lerp(0.18, a1, k);
    grua.b2.rotation.z = lerp(-2.98, rel, k);
  }
  const _punta = new V3();
  function puntaPluma() { grua.g.updateMatrixWorld(true); return _punta.set(grua.L2, 0, 0).applyMatrix4(grua.b2.matrixWorld); }

  /* ───────── Figura de escala (gunitado) ───────── */
  const fig = (() => {
    const m = std({ color: '#f0eee8', roughness: 0.82 });
    const g = new THREE.Group();
    const parte = (geo) => { const me = new THREE.Mesh(geo, m); g.add(me); return me; };
    const capsula = (r, L) => new THREE.CapsuleGeometry(r, L, 4, 10).translate(0, L / 2 + r, 0).scale(1 / (L + 2 * r), 1 / (L + 2 * r), 1 / (L + 2 * r));
    const geoPierna = capsula(0.092, 0.72), geoBrazo = capsula(0.062, 0.48);
    const piernas = [parte(geoPierna), parte(geoPierna)], brazos = [parte(geoBrazo), parte(geoBrazo)];
    const tronco = parte(new THREE.CapsuleGeometry(0.175, 0.34, 4, 12).scale(1, 1, 0.7));
    const cabeza = parte(new THREE.SphereGeometry(0.105, 14, 10).scale(0.92, 1.1, 1));
    g.visible = false;
    return { g, piernas, brazos, tronco, cabeza };
  })();
  grupo.add(conSombra(fig.g)); ocultos.push(fig.g);
  // Coloca una cápsula de largo unidad (de 0 a 1 en +Y, ya con su radio relativo) de A a B
  const _a = new V3(), _b = new V3(), _f = new V3(), _l = new V3();
  function hueso(me, A, B, grosor = 1) {
    _d.copy(B).sub(A); const L = _d.length();
    me.position.copy(A); me.quaternion.setFromUnitVectors(_y, _d.multiplyScalar(1 / Math.max(L, 1e-6)));
    me.scale.set(L * grosor, L, L * grosor);
  }
  /** pie: centro de los pies (suelo); mira: unitario horizontal hacia donde mira; manos: punto de agarre */
  function posarFigura(pie, mira, manos) {
    _l.crossVectors(mira, _y).normalize();   // a su derecha
    for (const s of [-1, 1]) {
      _a.copy(pie).addScaledVector(_l, s * 0.12).addScaledVector(mira, s * 0.09);
      _b.copy(pie).addScaledVector(_l, s * 0.1).setY(pie.y + 0.88);
      hueso(fig.piernas[s < 0 ? 0 : 1], _a, _b, 1.0);
      _a.copy(pie).addScaledVector(_l, s * 0.2).addScaledVector(mira, 0.03).setY(pie.y + 1.42);
      _b.copy(manos).addScaledVector(_l, s * 0.05).addScaledVector(mira, s < 0 ? -0.12 : 0.1);
      hueso(fig.brazos[s < 0 ? 0 : 1], _a, _b, 1.0);
    }
    fig.tronco.position.copy(pie).addScaledVector(mira, 0.04).setY(pie.y + 1.17);
    fig.tronco.rotation.set(0, Math.atan2(mira.x, mira.z), 0); fig.tronco.rotateX(0.12);
    fig.cabeza.position.copy(pie).addScaledVector(mira, 0.08).setY(pie.y + 1.63);
  }

  /* ───────── Actualización ───────── */
  function actualizar(v, { rm, gunita }) {
    let cambio = false;
    const vis = (o, si) => { if (o.visible !== si) { o.visible = si; cambio = true; } return si; };
    // Excavadora: entra desde el este marcha adelante (hacia el oeste), gira en el sitio hacia el vaso, cava y se va
    const km = v.maquina || 0;
    if (vis(exc.base, km > 0.001)) {
      exc.base.position.set(EXC.x + (1 - suave(km / 0.75)) * 8, 0, EXC.z);
      exc.base.rotation.y = lerp(Math.PI, 2 * Math.PI + GIRO_EXC, suave((km - 0.75) / 0.25));
      const [p, lleno] = km < 0.999 || v.excav <= 0 ? [POSE.viaje, false] : poseExc(v.excav);
      exc.torre.rotation.y = p[0]; exc.pluma.rotation.z = p[1]; exc.balancin.rotation.z = p[2]; exc.cazo.rotation.z = p[3];
      exc.carga.visible = lleno;
      cambio = true;
    }
    // Grúa y palés colgados
    const kg = v.grua || 0;
    let colgado = null;
    if (vis(grua.g, kg > 0.001)) {
      const vp = v.pales || 0;
      // Punta de la pluma: sobre el palé que va colgado (o sobre el siguiente, o de vuelta)
      let H;
      const altoCarga = (i) => d.alturaCarga(i);
      if (vp < 0.45 || vp >= 0.55) {
        const i = vp < 0.45 ? 0 : 1;
        if (i < pales.length) {
          const pp = posPale(i, vp);
          H = pp.pos.clone().setY(pp.pos.y + altoCarga(i) + 1.15);
          if (pp.colgado) colgado = { i, pp };
          if (vp >= 1) H.y = Math.max(H.y, Y_VUELO + 2.2);   // suelta y sube
        }
      } else {   // de vuelta del primero (ya en la terraza) al segundo (en el camión)
        const k = (vp - 0.45) / 0.1, A = new V3(pales[0].x, 0, pales[0].z), B = enCamion[1] || enCamion[0];
        const xz = enArco(A, B, suave(k));
        H = new V3(xz.x, Y_VUELO + 2.2, xz.z);
      }
      if (!H) H = enCamion[0].clone().setY(4);
      apuntar(_h.copy(H).setY(H.y + 0.75), suave(kg));
      const P = puntaPluma();
      const conGancho = kg > 0.999;
      grua.gancho.visible = conGancho;
      if (conGancho) {
        grua.gancho.position.copy(H);
        barra(grua.cuerdas, 0, H.clone().setY(H.y + 0.05), P, 0.012);
        if (colgado) {
          const { pp } = colgado, top = pp.pos.y + altoCarga(colgado.i), c = Math.cos(pp.giro), s = Math.sin(pp.giro);
          [[0.55, 0.37], [-0.55, 0.37], [0.55, -0.37], [-0.55, -0.37]].forEach(([x, z], k) => {
            _a.set(pp.pos.x + x * c + z * s, top, pp.pos.z - x * s + z * c);
            barra(grua.cuerdas, k + 1, _a, _b.copy(H).setY(H.y - 0.36), 0.011);
          });
        } else for (let k = 1; k < 5; k++) grua.cuerdas.setMatrixAt(k, cero);
      } else for (let k = 0; k < 5; k++) grua.cuerdas.setMatrixAt(k, cero);
      grua.cuerdas.instanceMatrix.needsUpdate = true;
      cambio = true;
    }
    // Figura con la lanza (la coloca maqueta-obra.js con el chorro)
    if (vis(fig.g, !!gunita && !rm)) {
      posarFigura(gunita.pie, gunita.mira, gunita.manos);
      cambio = true;
    }
    return cambio;
  }

  return { grupo, ocultos, actualizar, posPale };
}
