/* Aquareforma · Propuesta 5 · Mobiliario de la villa en coordenadas de la casa.
   El comedor y el salón se agrupan en una malla. La pantalla comparte la
   iluminación nocturna de las balizas y las sombras de contacto van aparte. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function amueblar(S, casa) {
  const ligero = S.calidad.movil || S.nivel < 2;
  const piezas = [], sombras = [], eje = new THREE.Vector3(0, 1, 0);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const alrededor = new THREE.Matrix4();
  function origen(x, y, z, giro = 0) {
    alrededor.makeRotationY(giro).setPosition(x, y, z);
  }
  function pieza(g, tono, x, y, z) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    const n = geo.attributes.position.count, c = new THREE.Color(tono), rgb = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) c.toArray(rgb, 3 * i);
    geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    piezas.push(geo.translate(x, y, z).applyMatrix4(alrededor));
  }
  function tabla(w, h, d, tono, x, y, z, r = 0, inclinacion = 0, giro = 0) {
    const g = r ? new S.RBG(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d);
    pieza(g.rotateZ(inclinacion).rotateX(giro), tono, x, y, z);
  }
  function palo(a, b, r0, r1, tono) {
    const dir = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(r1, r0, dir.length(), ligero ? 5 : 7, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(eje, dir.normalize()));
    pieza(g, tono, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  }
  function torno(perfil, color, x, y, z) {
    pieza(new THREE.LatheGeometry(perfil.map(([r, h]) => new THREE.Vector2(r, h)), ligero ? 12 : 24), color, x, y, z);
  }
  // La cámara panorámica puede quedar fuera de la zona de sombra del sol.
  // Degradado de oclusión en el pavimento, incluso en los perfiles sin SSAO.
  function contacto(x, z, rx, rz, fuerza, altura = 0) {
    const g = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
    const rgba = new Float32Array(4 * g.attributes.position.count);
    rgba[3] = fuerza;
    g.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
    sombras.push(g.scale(rx, 1, rz).translate(x, altura + 0.005, z).applyMatrix4(alrededor));
  }

  // Tablero de teca aceitada de 2 × 0,96 m, tirantes y travesaños remetidos.
  const teca = '#9F6844', canto = '#BB8658', lino = '#F2E6D0';
  origen(8.18, 0.12, -12.25);
  contacto(0, 0, 1.24, 1.81, 0.59);
  const vetas = ['#BA8658', '#BE8D61', '#B58053', '#BA875B', '#B68156', '#C18D60'];
  vetas.forEach((c, i) => tabla(0.155, 0.049, 2, c, (i - 2.5) * 0.161, 0.736, 0, ligero ? 0 : 0.006));
  for (const s of [-1, 1]) {
    tabla(0.049, 0.073, 1.59, teca, 0.341 * s, 0.68, 0);
    tabla(0.77, 0.08, 0.082, teca, 0, 0.673, 0.76 * s);
    for (const k of [-1, 1]) {
      tabla(0.09, 0.713, 0.088, teca, 0.326 * k, 0.354, 0.76 * s, 0, 0.123 * k);
      contacto(0.37 * k, 0.76 * s, 0.17, 0.17, 0.68);
    }
  }
  // Lebrillo de barro vidriado, limones y hojas junto a la fruta.
  torno([[0.075, 0], [0.12, 0.01], [0.17, 0.045], [0.19, 0.095], [0.18, 0.101], [0.154, 0.06], [0.095, 0.025], [0, 0.022]],
    '#468780', 0, 0.76, 0);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = i < 6 ? 0.103 : 0.05;
    const fruta = new THREE.SphereGeometry(1, ligero ? 6 : 9, 5).scale(0.057, 0.043, 0.042);
    pieza(fruta.rotateZ(0.55 * Math.cos(a)).rotateY(a), i % 3 ? '#FCC63A' : '#E5B121',
      r * Math.cos(a), i < 6 ? 0.851 : 0.916, r * Math.sin(a));
  }
  for (const s of [-1, 1]) {
    const hoja = new THREE.SphereGeometry(1, 7, 4).scale(0.035, 0.006, 0.081).rotateZ(0.6 - 0.48 * s);
    pieza(hoja.rotateX(-0.41 * s).rotateY(0.63 + 0.39 * s), '#4B672D', 0.06 * s, 0.912, 0.091 * s);
  }

  // Una silla, con los dos aros curvados del respaldo unidos por cordón de
  // exterior. Seis colocaciones con pequeñas diferencias de giro y distancia.
  origen(0, 0, 0);
  const inicio = piezas.length;
  tabla(0.445, 0.042, 0.483, teca, 0.012, 0.379, 0);
  tabla(0.457, 0.075, 0.46, lino, 0.018, 0.432, 0, 0.032);
  for (const s of [-1, 1]) {
    palo(V(0.207, 0, 0.25 * s), V(0.153, 0.646, 0.237 * s), 0.016, 0.025, teca);
    palo(V(-0.234, 0, 0.253 * s), V(-0.15, 0.4, 0.24 * s), 0.016, 0.026, teca);
    palo(V(-0.15, 0.4, 0.24 * s), V(-0.192, 0.809, 0.244 * s), 0.026, 0.02, canto);
    if (!ligero) pieza(new THREE.SphereGeometry(0.024, 8, 5), canto, -0.191, 0.809, 0.244 * s);
    tabla(0.37, 0.033, 0.05, canto, 0.002, 0.648, 0.241 * s, ligero ? 0 : 0.012, -0.037);
  }
  for (const alto of [0, 1]) {
    const arco = new THREE.TorusGeometry(0.344, alto ? 0.024 : 0.016, ligero ? 4 : 6, 9, 1.58);
    pieza(arco.rotateZ(Math.PI - 0.79).rotateX(Math.PI / 2), canto, 0.084 - 0.033 * alto, 0.491 + 0.318 * alto, 0);
  }
  const hebras = ligero ? 7 : 13;
  for (let i = 0; i < hebras; i++) {
    const a = (i / (hebras - 1) - 0.5) * 1.39, z = 0.344 * Math.sin(a), x = 0.084 - 0.344 * Math.cos(a);
    palo(V(x, 0.491, z), V(x - 0.033, 0.81, z), 0.009, 0.009, i % 2 ? '#C1A383' : '#B5916D');
  }
  const silla = mergeGeometries(piezas.splice(inicio));
  for (const [x, z, giro] of [[-0.77, -0.46, 0.05], [-0.74, 0.42, -0.09], [0.727, -0.45, 3.13], [0.798, 0.47, 3.27],
    [0.018, -1.265, -1.56], [-0.045, 1.284, 1.48]]) {
    origen(8.18 + x, 0.12, -12.25 + z, giro);
    piezas.push(silla.clone().applyMatrix4(alrededor));
    contacto(0, 0, 0.49, 0.49, 0.49);
    for (const a of [-0.234, 0.207]) for (const b of [-0.25, 0.25]) contacto(a, b, 0.09, 0.09, 0.63);
  }

  // Sofá frente al jardín. Los respaldos se recuestan sobre la estructura.
  origen(13.13, 0.16, -10.97);
  contacto(0, 0, 0.94, 1.92, 0.81);
  tabla(0.81, 0.115, 2.41, '#785033', 0, 0.058, 0);
  tabla(0.975, 0.16, 2.62, '#C7B79E', 0, 0.192, 0, 0.06);
  tabla(0.19, 0.54, 2.36, '#C7B79E', 0.383, 0.526, 0, 0.071);
  for (const s of [-1, 1]) {
    tabla(0.957, 0.414, 0.181, '#E2D6BF', 0, 0.42, 1.215 * s, 0.069);
    tabla(0.802, 0.197, 1.13, lino, -0.097, 0.356, 0.568 * s, 0.069);
    tabla(0.204, 0.533, 1.12, '#E6D8C0', 0.215, 0.65, 0.566 * s, 0.088, -0.174);
    tabla(0.22, 0.476, 0.48, s === 1 ? '#376974' : '#777F58', -0.025, 0.656, 0.851 * s, 0.105, -0.29, 0.156 * s);
  }
  tabla(0.194, 0.36, 0.5, '#BE7951', -0.12, 0.601, 0.549, 0.09, -0.33, -0.14);
  // Alfombra de yute, mesa de travertino y un par de libros.
  pieza(new THREE.CylinderGeometry(1, 1, 0.012, 28).scale(0.935, 1, 1.48), '#AC8760', -1.29, 0.006, 0);
  contacto(-1.3, 0, 0.76, 0.76, 0.6, 0.012);
  torno([[0.28, 0], [0.236, 0.314], [0.52, 0.314], [0.52, 0.372], [0, 0.372]], '#CAB697', -1.3, 0.012, 0);
  tabla(0.31, 0.042, 0.247, '#395454', -1.33, 0.405, -0.164);
  pieza(new THREE.BoxGeometry(0.25, 0.034, 0.18).rotateY(0.24), '#EDE1C7', -1.33, 0.443, -0.17);
  // Pantalla de fibras trenzadas sobre la mesa de centro.
  const altura = 1.86;
  torno([[0.00,2.4],[0.076,2.4],[0.076,2.465]],'#584937',-1.3,0,0);
  palo(V(-1.3, 2.71, 0), V(-1.3, altura + 0.39, 0), 0.009, 0.009, '#4D4035');
  torno([[0.4, 0], [0.37, 0.093], [0.18, 0.26], [0.117, 0.38], [0.052, 0.417], [0, 0.418]], '#C4985A', -1.3, altura, 0);
  torno([[0, 0.405], [0.103, 0.37], [0.166, 0.251], [0.36, 0.085], [0.39, 0]], '#D8B676', -1.3, altura, 0);
  for (const [r, h] of [[0.399, 0], [0.385, 0.046], [0.134, 0.354]]) {
    pieza(new THREE.TorusGeometry(r, 0.01, 4, 24).rotateX(Math.PI / 2), '#895C34', -1.3, altura + h, 0);
  }
  const difusor = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 6), S.mat.faroLuz);
  difusor.position.set(11.83, 0.16 + altura + 0.034, -10.97);
  casa.add(difusor);

  // Lámina enmarcada de los montes y el mar. Las tintas son planos de
  // color recortados en el mismo lote de geometría que el mobiliario.
  origen(15.085, 1.729, -10.97);
  tabla(0.046, 0.937, 1.87, '#764B2E', -0.023, 0, 0);
  tabla(0.009, 0.892, 1.826, '#FFEDD1', -0.048, 0, 0);
  pieza(new THREE.CircleGeometry(0.143, 24).rotateY(-Math.PI / 2), '#DB7043', -0.056, 0.133, 0.451);
  function montes(cotas, tono, x) {
    const borde = new THREE.Shape();
    borde.moveTo(-0.831, -0.366);
    cotas.forEach((y, i) => borde.lineTo(-0.831 + 1.662 * i / (cotas.length - 1), y));
    borde.lineTo(0.831, -0.366);
    pieza(new THREE.ShapeGeometry(borde).rotateY(-Math.PI / 2), tono, x, 0, 0);
  }
  montes([0.03, 0.089, 0.18, 0.12, 0.141, 0.079, 0.005, -0.12, -0.161], '#839080', -0.059);
  montes([-0.069, -0.04, -0.089, -0.104, -0.165, -0.105, 0.003, 0.045, 0.109], '#456967', -0.062);
  montes([-0.158, -0.242, -0.268, -0.226, -0.191], '#A7BBB0', -0.065);

  // Hornacina con repisas de roble. El arco tiene 28 cm de profundidad
  // para que se lean el intradós y las cerámicas también desde la puerta.
  origen(14.79, 0.16, -12.96);
  const muro = new THREE.Shape();
  muro.moveTo(-0.76, 0); muro.lineTo(0.76, 0); muro.lineTo(0.76, 2.46);
  muro.lineTo(-0.76, 2.46); muro.closePath();
  const arco = new THREE.Path();
  arco.moveTo(-0.545, 0.5); arco.lineTo(-0.545, 1.58);
  arco.absarc(0, 1.58, 0.545, Math.PI, 0, true);
  arco.lineTo(0.545, 0.5); arco.closePath();
  muro.holes.push(arco);
  pieza(new THREE.ExtrudeGeometry(muro,{ depth:0.28, bevelEnabled:false, curveSegments:10 })
    .rotateY(-Math.PI/2), '#EDE1CD', 0.28,0,0);
  tabla(0.035, 2.17, 1.11, '#8D7458',0.264,1.1,0);
  for (const y of [0.514,1.03,1.56]) tabla(0.326,0.041,1.12,'#AB7248',0.113,y,0);
  function jarron(x, y, z, s, color) {
    torno([[0.08,0],[0.108,0.035],[0.13,0.134],[0.106,0.185],[0.044,0.241],[0.044,0.3],
      [0.052,0.325],[0.037,0.325],[0.032,0.29],[0.029,0.23]].map(([r,h])=>[r*s,h*s]), color, x,y,z);
  }
  jarron(0.093,1.58,0.01,1.14,'#B06344');
  jarron(0.118,1.05,-0.27,0.78,'#F9E5BB');
  jarron(0.106,0.534,0.25,1.16,'#3F6866');
  for (let i=0;i<4;i++) {
    tabla(0.2,0.045,0.302,'#B8A184',0.097,0.56+i*0.047,-0.28+0.013*(i%2));
    tabla(0.18,0.236+i*0.022,0.06,i===1?'#AD553D':'#A6A986',0.115,1.17+i*0.011,0.12+i*0.069);
  }
  // Una planta de hoja grande junto al brazo del sofá, sin invadir el paso.
  origen(13.45,0.16,-9.12);
  contacto(0,0,0.55,0.5,0.69);
  torno([[0.167,0],[0.22,0.39],[0.235,0.397],[0.235,0.43],[0.194,0.43],[0.19,0.37]],'#B76E4E',0,0,0);
  pieza(new THREE.CylinderGeometry(0.199,0.19,0.05,14),'#534436',0,0.377,0);
  for (let i=0;i<(ligero ? 9 : 17);i++) {
    const ang = i*2.4, h = 0.64+0.085*(i%8), largo = 0.35+0.12*Math.sin(i*1.72);
    const radial = V(Math.cos(ang),0,Math.sin(ang)), pie = radial.clone().multiplyScalar(0.14);
    pie.y=h;
    palo(V(0,0.36,0),pie,0.009,0.005,'#5B682D');
    const hoja = new THREE.PlaneGeometry(1,1,2,6), p = hoja.attributes.position;
    for (let j=0;j<p.count;j++) {
      const t=p.getY(j)+0.5, a = p.getX(j), v=0.19*a*Math.sin(t*Math.PI);
      p.setXYZ(j,t*largo, (0.32+0.043*(i%4))*t-0.31*t*t+Math.abs(v)*0.43,v);
    }
    hoja.rotateY(-ang); hoja.computeVertexNormals();
    pieza(hoja,i%2?'#537036':'#799248',pie.x,pie.y,pie.z);
  }

  const mat = S.std({ vertexColors: true, roughness: 0.8 });
  // Luz rebotada de la corredera y la lámpara. El tejido de los cojines y
  // el trenzado de la pantalla se funden al alejarse del porche.
  mat.onBeforeCompile = function (sh) {
    sh.uniforms.uNight = S.U.uNight;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSalon;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSalon = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSalon; uniform float uNight;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Veta longitudinal en cada tabla del comedor. Se funde en el tono
        // de la madera al acercarse a un píxel para evitar aliasing al girar.
        vec3 pMesa = vSalon - vec3(8.18, 0.856, -12.25);
        float cerca = 1.0 - smoothstep(0.0015, 0.01, fwidth(pMesa.x));
        vec3 pLuz = vSalon-vec3(11.83,2.02,-10.97);
        float vis = 1.-smoothstep(0.003,0.02,max(fwidth(pLuz.y),fwidth(pLuz.z)));
        if (pLuz.y>0. && pLuz.y<0.42 && length(pLuz.xz)<0.42) {
          float urdimbre=sin(atan(pLuz.x,pLuz.z)*53.);
          diffuseColor.rgb *= 1.+vis*(0.19*urdimbre+0.17*sin(pLuz.y*325.+urdimbre*1.7));
        }
        if (vSalon.x>12.54 && vSalon.x<13.65 && abs(vSalon.z+10.97)<1.32) {
          vec3 q = vSalon-vec3(13.13,0.16,-10.97);
          float asiento = 1.-smoothstep(0.0,0.11,abs(q.y-0.456));
          diffuseColor.rgb *= 1.-0.21*asiento*smoothstep(-0.52,0.09,q.x)
            + 0.085*vis*sin(q.z*450.)*sin((q.y+q.x)*456.);
        }
        if (vSalon.y<0.18 && vSalon.x>10.9 && vSalon.x<12.78) {
          float radio = length((vSalon.xz-vec2(11.84,-10.97))/vec2(0.935,1.48));
          diffuseColor.rgb *= 0.96 + 0.12*vis*sin(radio*340.);
        }
        if (abs(pMesa.y) <= 0.025 && abs(pMesa.x) < 0.481 && abs(pMesa.z) < 1.001) {
          float tabla = floor(pMesa.x / 0.161);
          float u = pMesa.x * 295.0 + tabla * 37.0 + sin(pMesa.z * 4.1 + tabla * 7.0);
          float fibra = sin(u + 1.8 * sin(0.23 * u + pMesa.z * 3.0));
          diffuseColor.rgb *= 1.0 + cerca * (0.068 * fibra + 0.033 * sin(u * 2.8));
        }`)
      .replace('#include <opaque_fragment>', `
        float dentro = step(10.2, vSalon.x);
        float noche = smoothstep(0.25, 0.9, uNight);
        float d = distance(vSalon, vec3(11.83, 2.054, -10.97));
        float rebote = mix(0.095, 0.068 + 0.73 / (0.52 + d*d), dentro);
        outgoingLight *= mix(0.85, 0.46, dentro);
        outgoingLight += diffuseColor.rgb * vec3(0.094, 0.081, 0.067) * (1.0 - noche) * dentro;
        float arriba = inverseTransformDirection(normal, viewMatrix).y;
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.66, 0.35) * noche * rebote * (0.95 + 0.43 * arriba);
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'aqf-salon';
  const muebles = new THREE.Mesh(mergeGeometries(piezas), mat);
  muebles.castShadow = muebles.receiveShadow = true;
  casa.add(muebles, new THREE.Mesh(mergeGeometries(sombras),
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })));
}
