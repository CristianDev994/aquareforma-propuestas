/* Aquareforma · Propuesta 5 · Cubiertas de la casa, en coordenadas locales.
   Las canales, cobijas y limatesas tienen volumen. En las zonas altas del
   faldón la junta de las hiladas se filtra al alejarse de la casa. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glsl } from 'aqf3d';
import { aleatorio, C } from './base.js';

function barro(S) {
  const m = S.std({ roughness: 0.87, vertexColors: true });
  m.onBeforeCompile = function (sh) {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vTeja;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTeja = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vTeja;\n' + glsl('hash', 'ruidoValor'))
      .replace('#include <color_fragment>', `#include <color_fragment>
        // u y v están en piezas. Las piezas de cumbrera llevan su propio color.
        vec2 huella = fwidth(vTeja);
        if (vTeja.y >= 0.0) {
          float fila = fract(vTeja.y);
          float k = 1.0 - smoothstep(0.35, 1.20, max(huella.x, huella.y));
          float t = ruidoValor(floor(vTeja) * vec2(3.1, 2.7) + 1.0);
          float mota = ruidoValor(vTeja * 5.0);
          float cal = smoothstep(0.48, 0.94, ruidoValor(vTeja * 0.27) * 0.75 + 0.25 * mota);
          vec3 tinte = mix(vec3(0.67,0.54,0.49), vec3(1.33,1.52,1.65), t);
          tinte *= mix(vec3(1.0), vec3(0.91,1.16,1.43), cal);
          float sombra = smoothstep(0.0, 0.19, 1.0 - fila);
          float canto = 1.0 - smoothstep(0.0, 0.085, fila);
          diffuseColor.rgb *= mix(vec3(0.97), tinte * (0.41 + 0.48 * sombra +
            0.25 * canto + 0.22 * mota), k);
        }`);
  };
  m.customProgramCacheKey = () => 'aqf-barro-casa-1';
  return m;
}

export function crearTejados(S, casa) {
  const ligero = S.calidad.movil || S.nivel < 2;
  const azar = aleatorio(361), terracota = C('#BE704D'), tejaVieja = C('#AA5B40');
  const pos = [], color = [], uv = [], indices = [], cal = [], carpinteria = [];
  function vertice(x, y, z, c, k, u = 0, v = -1) {
    pos.push(x, y, z);
    color.push(c.r * k, c.g * k, c.b * k);
    uv.push(u, v);
  }
  // Dos vértices por muestra de la sección transversal de la teja.
  function unir() {
    const a = pos.length / 3 - 4;
    indices.push(a, a+2, a+1, a+1, a+2, a+3);
  }
  function caja(x, y, z, ancho, alto, fondo, tono) {
    const g = new THREE.BoxGeometry(ancho, alto, fondo).translate(x, y, z);
    if (!tono) { cal.push(g); return; }
    const colores = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colores.length; i += 3) tono.toArray(colores, i);
    g.setAttribute('color', new THREE.BufferAttribute(colores, 3));
    carpinteria.push(g);
  }

  // Paso en metros y sección desde el fondo de la canal hasta la cresta
  // de la cobija. Los extremos de cada tira se recortan en las diagonales.
  const perfil = ligero ? [0, 0.024, 0.084, 0.024] :
    [0, 0.005, 0.024, 0.074, 0.084, 0.074, 0.024, 0.005];
  function faldon(x, z, y, tx, tz, largo, subida, pendiente) {
    const n = Math.round(largo / 0.235), paso = largo / n;
    const u0 = Math.floor(azar() * 173);
    for (let i = 0; i < n; i++) {
      const c = terracota.clone().lerp(tejaVieja, azar() * 0.7);
      const arranque = 0.035 + 0.011 * azar();
      const desfase = 0.062 * azar();
      for (let j = 0; j <= perfil.length; j++) {
        const u = i + j / perfil.length, s = paso * u, h = perfil[j % perfil.length];
        const d = Math.min(s, largo - s, subida);
        const xx = x + s * tx, zz = z + s * tz, k = 0.66 + 4.2 * h;
        vertice(xx, y + h, zz, c, k, u0 + u, desfase);
        if (d > 1e-6) vertice(xx + tz * d, y + h + pendiente * d, zz - tx * d, c, k, u0 + u, d / 0.315 + desfase);
        // En las dos esquinas la sección se reduce a un solo vértice.
        const fin = pos.length / 3;
        if (i === 0 && j === 1) indices.push(fin-3, fin-2, fin-1);
        else if (j && d <= 1e-6) indices.push(fin-3, fin-1, fin-2);
        else if (j) unir();
      }
      // Boca de barro a la vista sobre la tabla de alero.
      for (let j = 0; j <= perfil.length; j++) {
        const s = paso * (i + j / perfil.length), h = perfil[j % perfil.length];
        const xx = x + s * tx, zz = z + s * tz;
        vertice(xx + tz * arranque, y - 0.027, zz - tx * arranque, c, 0.16);
        vertice(xx, y + h, zz, c, 0.75 - 4.5 * h);
        if (j) unir();
      }
    }

    // Cabezas de viga vistas bajo el tablero, a unos 60 cm entre ejes.
    const vigas = Math.round((largo - 1.04) / 0.61) + 1;
    for (let i = 0; i < vigas; i++) {
      const s = 0.52 + i * (largo - 1.04) / (vigas - 1);
      const x0 = x + tx * s + tz * 0.30, z0 = z + tz * s - tx * 0.30;
      caja(x0, y - 0.193, z0, tx ? 0.098 : 0.44, 0.122, tx ? 0.44 : 0.098,
        C('#795338').multiplyScalar(0.74 + azar() * 0.24));
    }
  }

  // Piezas de mayor calibre en las cumbreras y las cuatro limatesas.
  // La boca de cada pieza cubre el extremo de la anterior, algo más estrecho.
  function cumbrera(x, z, y, dx, dz, dy) {
    const l = Math.hypot(dx, dz), n = Math.round(l / 0.35), arcos = ligero ? 4 : 7;
    function seccion(j, t, r, c, k) {
      const a = (j / arcos - 0.5) * Math.PI, w = Math.sin(a) * r / l;
      const h = (j === 0 || j === arcos) ? -0.46 : Math.cos(a);
      vertice(x + dx * t - w * dz, y + dy * t + h * r,
        z + dz * t + w * dx, c, k * (0.76 + 0.24 * h));
    }
    for (let i = 0; i < n; i++) {
      const c = C('#CC8159').lerp(tejaVieja, azar() * 0.6);
      const t = i / n - 0.03 / l;
      for (let j = 0; j <= arcos; j++) {
        seccion(j, t, 0.149, c, 1.05);
        seccion(j, (i + 1) / n, 0.131, c, 0.76);
        if (j) unir();
      }
      // El grueso del canto tapa el hueco entre dos piezas al mirar de frente.
      if (i) for (let j = 0; j <= arcos; j++) {
        seccion(j, t, 0.126, c, 0.56);
        seccion(j, t, 0.149, c, 0.87);
        if (j) unir();
      }
    }
    // Mortero en los extremos vistos del caballete.
    for (const k of [0, 1]) {
      const inicio = pos.length / 3, r = k ? 0.131 : 0.149, t = k ? 1 : -0.03 / l;
      const px = x + dx * t, py = y + dy * t, pz = z + dz * t;
      vertice(px, py - 0.46 * r, pz, tejaVieja, 0.48);
      for (let j = 0; j <= arcos; j++) {
        seccion(j, t, r, terracota, 0.83);
        if (j) indices.push(inicio, inicio+j+1-k, inicio+j+k);
      }
    }
  }

  function cubierta(x0, x1, z0, z1, techo, vuelo) {
    x0 -= vuelo; x1 += vuelo; z0 -= vuelo; z1 += vuelo;
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    const a = x1 - x0, b = z1 - z0, d = Math.min(a, b) / 2, p = 0.316;
    const y = techo + 0.085;
    caja(x, techo - 0.087, z, a - 2*vuelo + 0.16, 0.12, b - 2*vuelo + 0.16);
    caja(x, y - 0.079, z, a - 0.085, 0.112, b - 0.085, C('#855B40'));
    caja(x, y - 0.042, z, a - 0.068, 0.036, b - 0.068, C('#543426'));
    faldon(x0, z0, y, 0, 1, b, d, p);
    faldon(x0, z1, y, 1, 0, a, d, p);
    faldon(x1, z1, y, 0, -1, b, d, p);
    faldon(x1, z0, y, -1, 0, a, d, p);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      cumbrera(x - sx*a/2, z - sz*b/2, y + 0.012, sx*d, sz*d, p*d);
    }
    cumbrera(x0 + d, z0 + d, y + p*d + 0.024, a - 2*d, b - 2*d, 0);
  }
  cubierta(11.85, 18.55, -19.3, -8.3, 6.04, 0.45);
  cubierta(8.40, 18.55, -7.55, -3.1, 3.10, 0.43);

  // Chimenea encalada con vierteaguas, cuatro huecos de salida y sombrerete.
  const x = 14.15, z = -17.11, y = 7.69;
  caja(x, y - 0.65, z, 0.68, 1.30, 0.78);
  caja(x, y - 0.05, z, 0.78, 0.08, 0.88);
  caja(x, y + 0.015, z, 0.84, 0.055, 0.94, tejaVieja);
  caja(x, y + 0.045, z, 0.63, 0.013, 0.73, C('#3B2F29'));
  for (const dx of [-0.267, 0.267]) for (const dz of [-0.317, 0.317]) {
    caja(x + dx, y + 0.193, z + dz, 0.136, 0.31, 0.136);
  }
  caja(x, y + 0.38, z, 0.82, 0.088, 0.92);
  caja(x, y + 0.452, z, 0.88, 0.065, 0.98, terracota);
  caja(x, y + 0.502, z, 0.75, 0.045, 0.85, tejaVieja);

  function agregar(g, m) {
    const parte = new THREE.Mesh(g, m);
    parte.castShadow = parte.receiveShadow = true;
    casa.add(parte);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  agregar(g, barro(S));
  agregar(mergeGeometries(cal), S.mat.revoco);
  agregar(mergeGeometries(carpinteria), S.std({ vertexColors: true, roughness: 0.85 }));
}
