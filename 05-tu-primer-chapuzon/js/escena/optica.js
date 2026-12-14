/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · optica.js
   Lámina de agua con óptica física, por sombreado analítico (lo que el encargo llama «sombreado analítico
   equivalente»; ver la decisión en docs/analisis-3d/progreso-05.md). Por cada píxel de la lámina:
   - Normal: brisa analítica (oleajePiscina, base.js) + simulación de ondas (olas.js) o, sin ella, los
     anillos analíticos de la v1.
   - Reflejo: el reflejo plano (reflejo.js; coronación, sombrilla, palmeras, casa) sobre el entorno HDR del
     cielo (el mismo cubo que ilumina la escena), con el Fresnel dieléctrico para el IOR 1,333 (F0 = 0,02).
     Sin reflejo plano (nivel 1, gobernador), solo el entorno.
   - Sol: destello GGX con la sombra del mapa de sombras de la luz en ese punto de la lámina.
   - Refracción: el rayo refractado (Snell, 1/1,333) se traza contra el vaso de verdad (paredes, perfil del
     suelo con su rampa, peldaños y rebosadero del desbordante) y en el punto que toca se sombrea el
     gresite (paleta + textura CC0): luz del sol refractada con su sombra (mapa de sombras en el punto de la
     superficie por el que entra), cáusticas (mapa por malla de causticas.js o, en el nivel 1, las
     analíticas), luz del cielo que entra por la ventana de Snell, oclusión de las esquinas, focos LED.
   - Agua: absorción de Beer-Lambert por el camino de la luz y por el de la vista, más la luz que el agua
     esparce (color «fondo» del gresite elegido) y la pérdida de radiancia al salir del agua (ley n²).
   - Espuma: cascada, orilla de la playa, labio del desbordante y donde la simulación agita el agua.
   Es opaca (lo calcula todo ella) y se pinta antes que el resto de opacos: el vaso de debajo no se pinta.
   Para N8AO: no recibe oclusión (userData.cannotReceiveAO) y, cuando N8AO la vuelve a pintar en sus
   búferes de transparencias, sale por el camino corto (uSoloAlfa).
   Código propio. Técnicas: trazado contra la caja de la piscina como en «WebGL Water» de Evan Wallace
   (MIT); Fresnel de Schlick; GGX (Trowbridge-Reitz); Beer-Lambert.
   ========================================================================== */
import * as THREE from 'three';
import { C, GLSL_COMUN, GLSL_GRESITE, GLSL_PERFIL } from './base.js';
import { GLSL_BRISA } from './olas.js';

/* Absorción (1/m) en el camino de la luz y en el de la vista (algo más fuerte: incluye lo que el agua esparce
   fuera del rayo). Rojo mucho más que azul: de ahí el turquesa. Agua de piscina limpia: casi la del agua pura
   (rojo ≈ 0,35, verde ≈ 0,06, azul ≈ 0,02 1/m; Pope y Fry, 1997). Antes llevaba el doble de verde y siete
   veces más azul y, en los recorridos oblicuos de la portada, el agua salía azul petróleo en vez de turquesa. */
const ABS_LUZ = 'vec3(0.34, 0.062, 0.022)', ABS_VISTA = 'vec3(0.38, 0.072, 0.03)';

export function crearMatAgua(S, uV) {
  const { U } = S;
  const u = {
    uTime: U.uTime, uNight: U.uNight, uLed: U.uLed, uLedOn: U.uLedOn, uSol: U.uSol, uSolCol: U.uSolCol, uLedCol: U.uLedCol, uEntorno: U.uEntorno,
    uDetalle: U.uDetalle, uCausticas: U.uCausticas,
    uTinte: { value: C('#3CC8D4') }, uOpac: { value: 1 }, uSoloAlfa: { value: 0 },
    // compartidos con el vaso (colores del gresite, focos)
    uTA: uV.uTA, uTB: uV.uTB, uTC: uV.uTC, uJunta: uV.uJunta, uFondo: uV.uFondo, uLeds: uV.uLeds,
    uTA0: uV.uTA0, uTB0: uV.uTB0, uTC0: uV.uTC0, uJunta0: uV.uJunta0, uOlaG: uV.uOlaG,
    uGresCol: uV.uGresCol, uGresNor: uV.uGresNor, uGresArm: uV.uGresArm, uGresUsa: uV.uGresUsa, uGresMedia: uV.uGresMedia,
    // forma del vaso (obra.js)
    uPisc: { value: new THREE.Vector4(-4, 4, -1.4, 2.6) }, uProf: { value: new THREE.Vector4(8, 1.6, 0, -0.14) },
    uBordes: { value: new THREE.Vector4(-0.02, -0.02, 0, 2.6) },
    uFocos: { value: [new THREE.Vector3(0, -99, 0), new THREE.Vector3(0, -99, 0), new THREE.Vector3(0, -99, 0), new THREE.Vector3(0, -99, 0)] },
    uFocosOn: { value: 0 }, uPotenciaLed: { value: 1 },
    uPeldMin: { value: [new THREE.Vector3(0, -99, 0), new THREE.Vector3(0, -99, 0), new THREE.Vector3(0, -99, 0)] },
    uPeldMax: { value: [new THREE.Vector3(0, -99, 0), new THREE.Vector3(0, -99, 0), new THREE.Vector3(0, -99, 0)] },
    // simulación, cáusticas, reflejo y sombra (los rellenan sus módulos)
    uOlas: { value: null }, uHayOlas: { value: 0 },
    uCaus: { value: null }, uCausDom: { value: new THREE.Vector4(0, 0, 1, 1) }, uHayCaus: { value: 0 },
    uReflejo: { value: null }, uReflejoMat: { value: new THREE.Matrix4() }, uHayReflejo: { value: 0 },
    uSombra: { value: null }, uSombraMat: { value: new THREE.Matrix4() }, uSombraP: { value: new THREE.Vector4(1024, 0, 1, 0) },
    // eventos (como en la v1)
    uOndas: { value: [new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0)] },
    uFlot: { value: new THREE.Vector3(0, 0, 0) }, uFlotP: { value: new THREE.Vector4(0, 0, 0, 0) }, uCaida: { value: new THREE.Vector4(0, 0, 0, 0.6) },
    uAro: { value: new THREE.Vector4(0, 1, 0, 1) }, // eje y expansión radial del flotador
    uAroX: { value: new THREE.Vector3(1, 0, 0) },
    uAroSol: { value: C('#FFC83D') }, uAroBlanco: { value: C('#FAFAF6') },
    uOrilla: { value: new THREE.Vector4(0, 0, 0, 0) }, uBorde: { value: new THREE.Vector4(0, 0, 0, 0) },
    // agua turbia al llenar (polvo y restos de obra) que la depuración aclara (obra.js, fase 6)
    uTurbio: { value: 0 },
    uChap: { value: new THREE.Vector4(0, 0, 0, -100) }   // chapuzón del flotador: centro (x, lámina, z) e instante (chapuzon.js)
  };
  const pasos = S.nivel >= 2 ? 10 : 6;
  const material = new THREE.ShaderMaterial({
    name: 'aguaAQF', uniforms: u,
    defines: { PASOS: pasos },
    vertexShader: /* glsl */`
      uniform float uTime, uDetalle, uHayOlas;
      uniform vec4 uPisc, uBordes;
      uniform sampler2D uOlas;
      varying vec3 vPos;
      ${GLSL_COMUN}
      ${GLSL_BRISA}
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vec2 st = (w.xz - uPisc.xz) / (uPisc.yw - uPisc.xz);
        float h = brisa(w.xz, uTime, 1.7 * (0.35 + 0.65 * uDetalle)).x;
        if (uHayOlas > 0.5) h += textureLod(uOlas, st, 0.0).r;
        // El desborde ha de acoplarse al labio de la cascada, a solo 5 mm de la lámina.
        float salida = 1.0 - uBordes.z * smoothstep(uPisc.w - 0.26, uPisc.w + 0.12, w.z);
        w.y += clamp(h, -0.035, 0.035) * salida;
        vPos = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uNight, uLed, uOpac, uDetalle, uCausticas, uSoloAlfa, uTurbio;
      uniform vec3 uSol, uSolCol, uTinte, uLedCol, uFlot, uFondo;
      uniform samplerCube uEntorno;
      uniform vec4 uPisc, uProf, uBordes;
      uniform vec3 uLeds[4], uFocos[4]; uniform float uFocosOn, uPotenciaLed; uniform vec4 uLedOn;
      uniform vec3 uPeldMin[3], uPeldMax[3];
      uniform sampler2D uOlas; uniform float uHayOlas;
      uniform sampler2D uCaus; uniform vec4 uCausDom; uniform float uHayCaus;
      uniform sampler2D uReflejo; uniform mat4 uReflejoMat; uniform float uHayReflejo;
      uniform sampler2DShadow uSombra; uniform mat4 uSombraMat; uniform vec4 uSombraP;
      uniform vec4 uOndas[3]; uniform vec4 uCaida, uOrilla, uBorde, uFlotP, uChap, uAro;
      uniform vec3 uAroX, uAroSol, uAroBlanco;
      varying vec3 vPos;
      ${GLSL_COMUN}
      ${GLSL_BRISA}
      ${GLSL_PERFIL}
      ${GLSL_GRESITE}
      const float PI_A = 3.14159265, INV_PI = 0.31830989;

      // anillos analíticos de la v1 (sin simulación): chapuzones, vaivén del flotador y cascada
      float alturaAnillos(vec2 p) {
        float t = uTime, h = 0.0;
        for (int i = 0; i < 3; i++) { vec4 o = uOndas[i]; float e = t - o.z;
          if (e > 0.0 && e < 5.0) { float d = distance(p, o.xy); float fr = e * 1.7;
            h += sin(d * 13.0 - e * 10.0) * exp(-abs(d - fr) * 1.8) * exp(-e * 0.8) * o.w * 0.05; } }
        vec2 pf = p - uFlot.xy; float df = length(pf) + 1e-4;
        h += sin(df * 20.0 - t * 4.5 + ruido(pf / df * 2.0 + t * 0.2) * 3.0) * 0.003 * exp(-df * 3.0) * uFlot.z * (0.4 + 0.9 * ruido(pf / df * 3.0 + 1.3));
        float dc = distance(p, vec2(uCaida.x, uCaida.y)); h += sin(dc * 26.0 - t * 14.0) * 0.006 * exp(-dc * 2.2) * uCaida.z;
        return h;
      }
      float ggxD(float nh, float a) { float a2 = a * a; float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI_A * d * d); }

      // sombra del sol (o la luna) en un punto del mundo: el mapa de sombras de la luz direccional, 4 tomas
      float sombraSol(vec3 w) {
        if (uSombraP.w < 0.5) return 1.0;
        vec4 c = uSombraMat * vec4(w, 1.0);
        vec3 s = c.xyz / c.w;
        s.z += uSombraP.y;
        if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
        vec2 r = vec2(uSombraP.z / uSombraP.x);
        return 0.25 * (texture(uSombra, vec3(s.xy + vec2(-0.7, -0.3) * r, s.z)) + texture(uSombra, vec3(s.xy + vec2(0.3, -0.7) * r, s.z))
          + texture(uSombra, vec3(s.xy + vec2(0.7, 0.3) * r, s.z)) + texture(uSombra, vec3(s.xy + vec2(-0.3, 0.7) * r, s.z)));
      }

      // sombra del flotador (toro de 0,36 m de radio y 0,12 de grueso): el rayo hacia el sol cruza su plano
      float sombraFlot(vec3 w, float camino) {
        if (uFlotP.w < 0.5 || uSol.y < 0.05) return 1.0;
        float s = dot(uFlotP.xyz - w, uAro.xyz) / max(0.08, dot(uSol, uAro.xyz));
        vec3 c = w + uSol * s - uFlotP.xyz;
        float d = abs(length(c) / uAro.w - 0.36);
        // El haz deja de ser paralelo al atravesar la lámina ondulada. La
        // penumbra se ensancha en el fondo, pero el destello se corta en seco.
        float penumbra = 0.012 + 0.009 * abs(s) + 0.039 * camino;
        return mix(0.07 + 0.13 * min(camino, 1.6), 1.0, smoothstep(0.12 - penumbra, 0.12 + penumbra, d));
      }

      // Intersección local del rayo refractado con la sección sumergida del tubo.
      // La proyección radial es suficiente en los pocos cm que se ven bajo el agua.
      // El eje y las costuras siguen la rotación y la compresión de la malla de PVC.
      vec3 aroSumergido(vec3 fondo, vec3 T, vec3 rf, float radio, float alto, float huella, vec3 luz) {
        vec3 eje = uAro.xyz;
        float sy = uAro.w * uAro.w;
        float dy = dot(T, eje);
        vec3 dr = T - eje * dy;
        vec2 o = vec2(radio / uAro.w - 0.36, alto * sy);
        vec2 v = vec2(dot(dr, rf) / max(0.001, radio * uAro.w), dy * sy);
        float a = max(dot(v, v), 0.001), b = dot(o, v);
        float s = max(-b / a, 0.0);
        float cerca = length(o + s * v);
        float aa = clamp(0.45 * huella, 0.001, 0.006);
        float peso = 1.0 - smoothstep(0.119 - aa, 0.119 + aa, cerca);
        float d = max(0.0, s - sqrt(max(0.0144 - cerca * cerca, 0.0) / a));
        vec3 radial = normalize(rf + d * dr);
        vec3 N = normalize(radial * (o.x + d * v.x) / uAro.w + eje * (o.y + d * v.y) * sy);
        float x = dot(radial, uAroX), z = dot(radial, cross(uAroX, eje));
        float costura = x * z * (x * x - z * z);
        vec3 lona = mix(uAroSol, uAroBlanco, smoothstep(-aa, aa, costura));
        vec3 PVC = lona * luz * (0.32 + 0.34 * max(dot(N, uSol), 0.0));
        return mix(fondo, PVC * exp(-${ABS_VISTA} * d), peso);
      }

      // trazado del rayo refractado contra el vaso. tipo: 0 suelo, 1 pared, 2 peldaño, 3 rebosadero
      struct Impacto { vec3 q; vec3 n; float tipo; };
      Impacto trazarVaso(vec3 P, vec3 d) {
        Impacto im;
        float x0 = uPisc.x, x1 = uPisc.y, z0 = uPisc.z, z1 = uPisc.w;
        vec3 pr = uProf.xyz;
        d.y = min(d.y, -1e-3);
        if (P.z > z1 + 0.002) {   // lámina sobre el rebosadero (desbordante): unos milímetros de agua
          float tR = max(P.y - uBordes.y, 0.0) / -d.y;
          im.q = P + d * tR; im.n = vec3(0.0, 1.0, 0.0); im.tipo = 3.0;
          return im;
        }
        vec3 ds = vec3(abs(d.x) < 1e-4 ? 1e-4 : d.x, d.y, abs(d.z) < 1e-4 ? 1e-4 : d.z);
        float tx = ((ds.x < 0.0 ? x0 : x1) - P.x) / ds.x;
        float tz = ((ds.z < 0.0 ? z0 : z1) - P.z) / ds.z;
        float tW = max(min(tx, tz), 0.0);
        vec3 nW = tx < tz ? vec3(-sign(ds.x), 0.0, 0.0) : vec3(0.0, 0.0, -sign(ds.z));
        // suelo: avance por tramos y bisección (el perfil tiene la rampa de la playa, no es un plano)
        // Con la cámara casi cenital la pared puede quedar a kilómetros a lo largo del
        // rayo. Acotar la búsqueda al fondo más profundo mantiene la precisión milimétrica.
        float tMax = min(tW, max(P.y + pr.y + 0.01, 0.0) / -d.y);
        float tA = 0.0, tB = -1.0;
        for (int i = 1; i <= PASOS; i++) {
          float t = tMax * float(i) / float(PASOS);
          vec3 X = P + d * t;
          if (X.y < -profundidadG(clamp(X.x, x0, x1), pr)) { tB = t; break; }
          tA = t;
        }
        float tH = tW; vec3 nH = nW; float tipo = 1.0;
        if (tB > 0.0) {
          for (int k = 0; k < 6; k++) {
            float tm = 0.5 * (tA + tB); vec3 X = P + d * tm;
            if (X.y < -profundidadG(clamp(X.x, x0, x1), pr)) tB = tm; else tA = tm;
          }
          // Interpolar entre los dos últimos puntos evita que las juntas bailen al cambiar
          // de intervalo por una variación pequeña del ángulo de entrada.
          float a = P.y + d.y * tA + profundidadG(P.x + d.x * tA, pr);
          float b = P.y + d.y * tB + profundidadG(P.x + d.x * tB, pr);
          tH = mix(tA, tB, clamp(a / max(a - b, 1e-6), 0.0, 1.0));
          float xh = P.x + d.x * tH;
          float dp = (profundidadG(clamp(xh + 0.01, x0, x1), pr) - profundidadG(clamp(xh - 0.01, x0, x1), pr)) * 50.0;
          nH = normalize(vec3(dp, 1.0, 0.0)); tipo = 0.0;
        }
        for (int k = 0; k < 3; k++) {   // peldaños de la escalera de obra
          vec3 a = (uPeldMin[k] - P) / ds, b = (uPeldMax[k] - P) / ds;
          vec3 mn = min(a, b), mx = max(a, b);
          float t0 = max(max(mn.x, mn.y), mn.z), t1 = min(min(mx.x, mx.y), mx.z);
          if (t1 > t0 && t0 > 0.0 && t0 < tH) {
            tH = t0; tipo = 2.0;
            nH = t0 == mn.x ? vec3(-sign(ds.x), 0.0, 0.0) : (t0 == mn.y ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, -sign(ds.z)));
          }
        }
        im.q = P + d * tH; im.n = nH; im.tipo = tipo;
        return im;
      }

      // oclusión de las esquinas del vaso (las superficies cercanas tapan cielo y rebotes)
      float aoEsquina(float d) { return 1.0 - 0.42 * exp(-max(d, 0.0) / 0.24); }

      // Fracción reflejada de luz no polarizada, media de las dos polarizaciones.
      float fresnelAgua(float c) {
        float t = sqrt(1.0 - 0.5625 * (1.0 - c * c));
        float s = (0.75 * c - t) / (0.75 * c + t);
        float p = (c - 0.75 * t) / (c + 0.75 * t);
        return 0.5 * (s * s + p * p);
      }

      // La lámina es opaca y su rayo no ve las piezas de accesorios.js. Reproducir su huella
      // en las mismas coordenadas conserva el sumidero, las boquillas y los skimmers al llenar.
      vec3 accesorios(Impacto im, vec3 alb, float aa) {
        vec3 q = im.q;
        if (im.tipo == 0.0) {
          vec2 d = abs(q.xz - vec2(uPisc.x + 0.84 * uProf.x, 0.5 * (uPisc.z + uPisc.w)));
          float borde = max(d.x, d.y);
          if (borde < 0.22) {
            float ranura = 0.02 - abs(mod(d.y, 0.04) - 0.02);
            float hueco = (1.0 - smoothstep(0.006 - aa, 0.006 + aa, ranura))
                          * (1.0 - smoothstep(0.11 - aa, 0.11 + aa, borde));
            hueco = mix(hueco, 0.30 * (1.0 - smoothstep(0.09, 0.13, borde)), smoothstep(0.005, 0.017, aa));
            vec3 rejilla = vec3(0.58, 0.61, 0.6) * (1.0 - 0.94 * hueco);
            alb *= 1.0 - 0.36 * (1.0 - smoothstep(0.15, 0.16 + aa, borde));
            alb = mix(alb, rejilla, 1.0 - smoothstep(0.15 - aa, 0.15 + aa, borde));
          }
        } else if (im.tipo == 1.0) {
          float y = q.y - (-0.14 + 0.105 * uBordes.z);
          float x = q.x - uPisc.x;
          if (im.n.z < -0.5 && uBordes.z < 0.5) {
            vec2 d = vec2(abs(abs(q.x) - uProf.x * 0.18), abs(y + 0.02));
            float marco = max(d.x - 0.13, d.y - 0.085);
            float boca = max(d.x - 0.10, abs(y + 0.03) - 0.05);
            alb = mix(alb, vec3(mix(0.013, 0.78, smoothstep(-aa, aa, boca))), 1.0 - smoothstep(-aa, aa, marco));
          } else {
            float dx = 1.0;
            if (im.n.z > 0.5) {
              dx = abs(abs(q.x) - uProf.x * 0.20);
              if (uProf.z > 0.3) dx = min(dx, abs(x - uProf.x * 0.88));
            } else if (im.n.x > 0.5 && uProf.z <= 0.3) dx = q.z - mix(uPisc.z, uPisc.w, 0.68);
            float r = length(vec2(dx, y + 0.35));
            float ojo = smoothstep(0.024 - aa, 0.024 + aa, r);
            alb = mix(alb, vec3(mix(0.016, 0.78, ojo)), 1.0 - smoothstep(0.05 - aa, 0.05 + aa, r));
          }
        }
        return alb;
      }

      // Lente difusora de cada LED. Proyecta un haz ancho hacia dentro del vaso,
      // ligeramente inclinado al fondo. Integrar 1/r² a lo largo de la vista da el halo.
      void iluminar(vec3 centro, vec3 foco, float brillo, vec3 q, vec3 nq, vec3 Dv, float dv, float aa,
                    inout float ledQ, inout float ledV, inout float disco, inout float discoOn) {
        float radio = distance(q, foco), filtro = max(0.004, aa);
        float di = 1.0 - smoothstep(0.09 - filtro, 0.09 + filtro, radio);
        float lente = 1.0 - smoothstep(0.072 - filtro, 0.072 + filtro, radio);
        disco = max(disco, 0.42 * di + 0.58 * lente);
        if (brillo <= 0.0) return;
        discoOn = max(discoOn, lente * brillo);
        vec3 L = centro - q;
        float d2 = dot(L, L), d = max(sqrt(d2), 0.001);
        float eje = sign(centro.z - foco.z);
        float cono = dot(vec2(L.y, -L.z * eje), vec2(0.32, 0.947)) / d;
        float haz = 0.42 + 1.76 * smoothstep(0.06, 0.94, cono);
        ledQ += brillo * haz * max(dot(nq, L / d), 0.0) * exp(-0.28 * d) / (0.06 + d2);
        // El haz ilumina desde un centro virtual, pero la dispersión nace
        // en el difusor de la pared. El radio de la lente suaviza la integral.
        vec3 OP = mix(foco, centro, 0.1) - vPos;
        float tc = dot(OP, Dv);
        vec3 radial = OP - Dv * tc;
        float h = sqrt(dot(radial, radial) + 0.0064);
        // La lente abre un abanico hacia el centro. Estimar su apertura
        // en el punto más cercano del tramo sumergido, sin marchar por el rayo.
        vec3 hazVista = Dv * clamp(tc, 0.0, dv) - OP;
        float cosVista = (eje * hazVista.z * 0.947 - 0.32 * hazVista.y)
                       * inversesqrt(0.025 + dot(hazVista, hazVista));
        float dispersionLed = 0.64 + 1.21 * smoothstep(0.15, 0.94, cosVista);
        ledV += brillo * dispersionLed * (atan((dv - tc) / h) + atan(tc / h)) / h * exp(-0.3 * length(OP));
      }

      void main() {
        if (uSoloAlfa > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec2 p = vPos.xz;
        float fBrisa = 0.35 + 0.65 * uDetalle;

        // ---- normal de la lámina
        vec2 g = brisa(p, uTime, 1.7 * fBrisa).yz;
        // Rizos de 6 a 9 cm sobre las crestas. Desaparecen antes de medir menos de
        // cuatro píxeles para que el sol no deje una salpicadura de puntos al moverse.
        float huella = length(fwidth(p));
        float detalle = (1.0 - smoothstep(0.007, 0.021, huella)) * fBrisa;
        vec2 fase = vec2(74.0 * p.x + 37.0 * p.y, 37.0 * p.x - 93.0 * p.y);
        fase += vec2(27.5, -31.4) * uTime + 22.0 * g;
        // También se comprimen sobre la pendiente de otra ola. Filtrar cada
        // dirección antes de Nyquist mantiene los rizos que aún se distinguen.
        vec2 onda = cos(fase) * (1.0 - smoothstep(vec2(1.0), vec2(3.14), fwidth(fase)));
        g += vec2(onda.x + 0.4 * onda.y, 0.5 * onda.x - onda.y) * (0.007 * detalle);
        vec2 uvO = (p - uPisc.xz) / (uPisc.yw - uPisc.xz);
        vec4 ol = texture(uOlas, uvO);
        g += ol.ba * uHayOlas;
        if (uHayOlas < 0.5) {
          float e = 0.025, h0 = alturaAnillos(p);
          g += vec2(alturaAnillos(p + vec2(e, 0.0)) - h0, alturaAnillos(p + vec2(0.0, e)) - h0) / e;
        }
        // chapuzón: tres trenes de ondas que se abren desde el impacto (cortas y lentas, largas y rápidas,
        // como en el agua de verdad) y se apagan en unos 3 s; con la simulación, además de lo suyo. Pendiente
        // analítica (radial) de un paquete r = 0,48 + v τ: cambian el Fresnel y el reflejo, que es como se ven.
        float tauR = uTime - uChap.w;
        if (tauR > 0.0 && tauR < 3.3) {
          vec2 dpv = p - uChap.xz; float dR = length(dpv) + 1e-4, gR = 0.0, anchoR = 0.02 + 0.05 * tauR;
          // ronda 5: ni círculos perfectos ni la misma fuerza en todo el contorno (se leía como una diana): el frente
          // se deforma con el rumbo (más cuanto más se abre) y con el agua que encuentra, y cada tramo lleva su energía
          vec2 dirR = dpv / dR;
          float dRw = dR + (ruido(dirR * 2.3 + 4.1) - 0.5) * 0.2 * tauR + (ruido(p * 3.1 + vec2(tauR * 0.4, 2.0)) - 0.5) * 0.06;
          float fuerzaR = 0.45 + 1.1 * ruido(dirR * 3.1 + 1.7);
          #define TREN_AQF(VEL, K, A) { float xr = dRw - 0.48 - VEL * tauR; gR += A * fuerzaR * K * cos(K * xr) * exp(-xr * xr / anchoR); }
          TREN_AQF(0.5, 28.0, 0.006) TREN_AQF(0.8, 18.0, 0.009) TREN_AQF(1.15, 11.0, 0.012)
          #undef TREN_AQF
          // el rebote (0,68 s) deja su propio anillo, pequeño
          float tr2 = tauR - 0.68;
          if (tr2 > 0.0) { float xr = dR - 0.45 - 0.6 * tr2; gR += 0.004 * 24.0 * cos(24.0 * xr) * exp(-xr * xr / (0.015 + 0.04 * tr2)) * exp(-tr2 * 1.4); }
          g += gR * exp(-tauR * 0.85) * smoothstep(0.0, 0.06, tauR) * (1.0 - smoothstep(2.6, 3.3, tauR)) * dpv / dR;
        }
        // Menisco donde el agua moja el perímetro y el tubo del flotador. La pendiente
        // rompe la continuidad del reflejo y sitúa los objetos en la superficie.
        vec2 d0 = p - uPisc.xz, d1 = uPisc.yw - p;
        d0.x += uProf.z;
        d1.y += uBordes.z;
        float ancho = max(0.009, huella * 0.52);
        g += 0.19 * (exp(-max(d1, vec2(0.0)) / ancho) - exp(-max(d0, vec2(0.0)) / ancho));
        // El menisco sigue la intersección del vinilo con cada cresta, incluso al cabecear.
        vec3 deltaAro = vPos - uFlotP.xyz;
        float altoAro = dot(deltaAro, uAro.xyz);
        vec3 rf = deltaAro - altoAro * uAro.xyz;
        float radio = length(rf), aro = radio - 0.36 * uAro.w;
        float hAro = abs(altoAro) * uAro.w * uAro.w;
        float contacto = uFlotP.w * (1.0 - smoothstep(0.103, 0.125, hAro));
        float mojado = uAro.w * sqrt(max(0.0144 - hAro * hAro, 0.0));
        float dAro = max(abs(aro) - mojado, 0.0);
        g -= 0.19 * contacto * sign(aro) * exp(-dAro / clamp(ancho, 0.011, 0.025)) * rf.xz / max(radio, 0.001);
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vPos);
        float nv = clamp(dot(n, V), 0.001, 1.0);
        float F = fresnelAgua(nv);

        // ---- reflejo: plano (si lo hay) sobre el entorno
        vec3 R = reflect(-V, n); R.y = abs(R.y);
        // El cielo está prefiltrado por rugosidad. Usar un reflejo más ancho
        // donde los rayos divergen evita puntos duros al cruzar el horizonte.
        float dispersion = smoothstep(0.018, 0.145, length(fwidth(R)));
        vec3 env = textureLod(uEntorno, R, 0.35 + 1.2 * (1.0 - uDetalle) + 0.95 * dispersion).rgb;
        // El aro, pegado al agua, necesita mucho menos desplazamiento que el jardín.
        // La textura plana se desvanece fuera de cuadro en vez de estirar su último píxel.
        float brazo = mix(4.0, 0.18 + dAro, contacto * (1.0 - smoothstep(0.04, 0.4, dAro)));
        vec4 cr = uReflejoMat * vec4(vPos + R * brazo, 1.0);
        vec2 uvR = cr.xy / max(cr.w, 0.001);
        vec2 margen = min(uvR, 1.0 - uvR);
        float visibleR = smoothstep(0.0, 0.014, min(margen.x, margen.y));
        vec4 pr = texture(uReflejo, clamp(uvR, vec2(0.001), vec2(0.999)));
        vec3 refl = mix(env, pr.rgb + env * (1.0 - pr.a), uHayReflejo * visibleR);

        // ---- destello del sol (GGX) con su sombra
        float somP = sombraSol(vPos + vec3(0.0, 0.03, 0.0)) * sombraFlot(vPos, 0.0);
        vec3 H = normalize(V + uSol);
        float nl = max(dot(n, uSol), 0.0);
        float Fh = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
        // Integramos el destello sobre la variación de normales de cada píxel.
        float alpha = mix(0.023, 0.013, detalle) + min(0.024, 0.20 * length(fwidth(g)));
        vec3 esp = uSolCol * ggxD(clamp(dot(n, H), 0.0, 1.0), alpha) * Fh * nl * 0.25 / max(nv, 0.15) * somP;
        // Dejar margen para el resplandor del posproceso, sin que una cresta
        // sature también las teselas de alrededor al mirar al sol.
        esp = esp / (1.0 + esp * 0.10);

        // ---- refracción: lo que se ve del vaso a través del agua
        vec3 T = refract(-V, n, 0.75);
        Impacto im = trazarVaso(vPos, T);
        Gresite gr = gresite(im.q, im.n);
        vec3 q = im.q, nq = im.n;
        float x0 = uPisc.x, x1 = uPisc.y, z0 = uPisc.z, z1 = uPisc.w;

        // luz del sol que llega a q: entra por ps (en la superficie), con su sombra, sus cáusticas y su absorción
        vec3 rs = refract(-uSol, vec3(0.0, 1.0, 0.0), 0.75);
        float sy = max(-rs.y, 0.05);
        float sS = max(uProf.w - q.y, 0.0) / sy;
        vec3 ps = q - rs * sS;
        // cáusticas: mapa por malla (el punto de pared se lleva por el rayo de sol hasta el suelo virtual)
        vec3 X = q;
        if (nq.y < 0.5) {
          float t = 0.0;
          for (int i = 0; i < 3; i++) { vec3 Y = q + rs * t; t = (q.y + profundidadG(clamp(Y.x, x0, x1), uProf.xyz)) / sy; }
          X = q + rs * max(t, 0.0);
        }
        // A la huella de la refracción se suma el diámetro del disco solar
        // proyectado hasta el fondo y el barrido de la ola durante la exposición.
        vec2 uvHaz = (X.xz - uCausDom.xy) * uCausDom.zw;
        vec2 tamHaz = vec2(textureSize(uCaus, 0));
        vec2 dxHaz = dFdx(uvHaz) * tamHaz, dyHaz = dFdy(uvHaz) * tamHaz;
        vec2 escalaHaz = tamHaz * uCausDom.zw;
        float radioHaz = (0.008 + 0.007 * sS) * min(escalaHaz.x, escalaHaz.y);
        float areaHaz = max(dot(dxHaz, dxHaz), dot(dyHaz, dyHaz)) + radioHaz * radioHaz;
        vec3 haz = textureLod(uCaus, uvHaz, 0.5 * log2(max(1.0, areaHaz))).rgb;
        float cauMalla = min(haz.r, 14.0);
        // La misma onda que concentra el sol desplaza la sombra de las hojas
        // y del aro. En una pared solo cuenta el trayecto hasta el impacto.
        vec2 desvio = clamp(haz.gb / max(haz.r, 0.05), vec2(-0.15), vec2(0.15));
        float recorrido = sS / max(sS + distance(q, X), 0.01);
        vec3 entrada = ps;
        entrada.xz += desvio * (uHayCaus * recorrido);
        float somQ = sombraSol(entrada + vec3(0.0, 0.03, 0.0)) * sombraFlot(entrada, sS);
        float dentro = smoothstep(-0.03, 0.03, min(min(ps.x - x0, x1 - ps.x), min(ps.z - z0, max(z1, uBordes.w) - ps.z)));
        // ronda 6: las analíticas solo si hacen falta (antes se calculaban también con las de la malla, que las
        // tapaban) y las dos con su peso, para fundirlas cuando el gobernador las recorta o las repone
        float cau = dentro;
        if (uHayCaus < 0.999 && uCausticas > 0.001) {
          float cauAna = mix(1.0, causticaPiscina(faseBrisa(ps.xz, uTime), uTime, sS, 2.35 * fBrisa), uCausticas);
          cauAna = mix(1.0, cauAna, clamp(1.0 - length(fwidth(ps.xz)) * 5.0, 0.0, 1.0));   // sin centelleo a lo lejos
          cau *= cauAna;
        }
        cau = mix(cau, cauMalla, uHayCaus);
        // El disco solar tiene anchura. En los pliegues más finos y a distancia
        // la energía se reparte entre las teselas, incluso en los valles de la red.
        float difusion = 0.25 + 0.47 * smoothstep(0.025, 0.13, length(fwidth(X.xz)));
        // Las crestas con pliegues subpíxel concentran menos luz que el rayo puntual.
        float pico = max(cau - 1.25, 0.0);
        cau -= pico * (1.0 - 1.0 / (1.0 + 0.28 * pico));
        cau = mix(cau, dentro, difusion);
        cau = mix(cau, 1.0, uTurbio * 0.85);   // en agua turbia la luz se difumina antes de enfocarse
        // pulso de cáusticas del chapuzón: un anillo de luz que corre por el fondo y se apaga
        float tauP = uTime - uChap.w;
        if (tauP > 0.0 && tauP < 3.0) {
          float dP = distance(ps.xz, uChap.xz), rP = 0.45 + 1.5 * tauP, aP = 0.16 + 0.12 * tauP;
          cau *= 1.0 + 0.85 * exp(-(dP - rP) * (dP - rP) / (aP * aP)) * exp(-tauP * 1.3);
        }
        vec3 trS = exp(-(${ABS_LUZ} + uTurbio * 1.4) * sS);
        vec3 Esol = uSolCol * max(dot(nq, -rs), 0.0) * somQ * cau * trS * 0.97 * step(0.0, uSol.y);
        // luz del cielo: la que entra por la ventana de Snell, menos en las paredes y en las esquinas
        vec3 irr = textureLod(uEntorno, vec3(0.0, 1.0, 0.0), 5.0).rgb * PI_A;
        float profQ = max(uProf.w - q.y, 0.0);
        float hF = q.y + profundidadG(clamp(q.x, x0, x1), uProf.xyz);
        vec2 esq = min(q.xz - uPisc.xz, uPisc.yw - q.xz);
        // No contar la cara que se está sombreando como obstáculo.
        float ao = im.tipo == 1.0 ? aoEsquina(abs(nq.x) > 0.5 ? esq.y : esq.x) * aoEsquina(hF)
                                  : aoEsquina(esq.x) * aoEsquina(esq.y);
        ao = im.tipo > 2.5 ? 1.0 : ao;
        vec3 Ecielo = irr * (0.5 + 0.5 * nq.y) * exp(-${ABS_LUZ} * profQ * 1.25) * gr.ao * ao * 0.93;
        // ---- focos LED (de noche), cada uno con su brillo (uLedOn: se encienden uno tras otro). La luz cae de verdad
        // con la distancia (inversa del cuadrado, suavizada, y la absorción del agua): un núcleo brillante junto a
        // cada foco que se apaga hacia el otro extremo del vaso, sin el término constante que antes lo aplanaba
        // todo a un cian uniforme. El agua esparce algo de esa luz en el camino de la vista: la integral de 1/r²
        // a lo largo del rayo (distancia mínima h del rayo al foco) da el resplandor alrededor de cada uno.
        // Desenrollado y solo con los focos puestos (rama uniforme): de día y sin LED no cuesta nada, y sin
        // indexar uLedOn en un bucle (ANGLE lo emulaba en D3D).
        float aa = clamp(0.40 * length(fwidth(q)), 0.001, 0.045);
        float dv = distance(q, vPos);
        float ledQ = 0.0, ledV = 0.0, disco = 0.0, discoOn = 0.0;
        if (uFocosOn > 0.001 || uLed > 0.0005) {
          vec3 Dv = (q - vPos) / max(dv, 1e-4);
          iluminar(uLeds[0], uFocos[0], uLedOn.x, q, nq, Dv, dv, aa, ledQ, ledV, disco, discoOn);
          iluminar(uLeds[1], uFocos[1], uLedOn.y, q, nq, Dv, dv, aa, ledQ, ledV, disco, discoOn);
          iluminar(uLeds[2], uFocos[2], uLedOn.z, q, nq, Dv, dv, aa, ledQ, ledV, disco, discoOn);
          iluminar(uLeds[3], uFocos[3], uLedOn.w, q, nq, Dv, dv, aa, ledQ, ledV, disco, discoOn);
          disco *= uFocosOn;  // el brillo ya lleva el fundido de uLedOn
        }
        // Al perderse las juntas por distancia permanece la variación de tono entre paños.
        float anchoUV = length(fwidth(gr.uv));
        float matiz = (ruido(gr.uv * 4.65 + 0.62) - 0.5) * (1.0 - smoothstep(0.06, 0.25, anchoUV))
                    + (ruido(gr.uv * 1.17 + 3.14) - 0.5) * 0.6 * (1.0 - smoothstep(0.25, 1.0, anchoUV));
        vec3 porcelana = gr.color * (1.0 + 0.17 * matiz * gr.lejos);
        vec3 alb = mix(accesorios(im, porcelana, aa), vec3(0.82), disco);
        // interreflexión fondo-superficie: de la luz que sube del gresite, la cara de abajo de la lámina devuelve
        // casi la mitad hacia el fondo (reflexión total interna por encima de 48,6°: 1 - 1/n² = 0,43, más el
        // Fresnel del resto), que vuelve a subir: serie geométrica k / (1 - k), con k = albedo · 0,47 · ida y
        // vuelta. Esa luz no es la del punto: la reflexión total la reparte a varios metros, así que se suma la
        // media del fondo (la parte al sol que deja la sombra de las paredes, más el cielo). La franja en sombra
        // de la pared se aclara con la luz del resto del vaso, como en una piscina de verdad, y el turquesa gana
        // luz (+20-30 % en verde y azul con el gresite turquesa, más con el blanco; casi nada en rojo)
        float Dm = max(uProf.w + profundidadG(0.5 * (x0 + x1), uProf.xyz), 0.3);
        float fSol = clamp(1.0 - Dm * abs(rs.x) / (sy * max(x1 - x0, 0.5)), 0.0, 1.0) * clamp(1.0 - Dm * abs(rs.z) / (sy * max(z1 - z0, 0.5)), 0.0, 1.0);
        vec3 Emedia = uSolCol * sy * fSol * exp(-${ABS_LUZ} * Dm / sy) * step(0.0, uSol.y) + irr * exp(-${ABS_LUZ} * Dm * 1.25) * 0.85;
        vec3 kI = mix(alb, uJunta, 0.065) * 0.40 * exp(-${ABS_LUZ} * 3.0 * Dm) * (0.45 + 0.55 * ao);
        // ronda 6: lo que rebota de los focos por todo el vaso (gresite y reflexión total bajo la lámina): parte de
        // su luz llega repartida a todas partes y los rebotes la multiplican, como a la del sol. Sin ella, de noche
        // el vaso quedaba en penumbra salvo un charco junto a cada foco
        // Potencia repartida entre los cuatro difusores. La óptica se
        // regula con la superficie, evitando saturar los vasos pequeños.
        float areaLed = max((x1 - x0) * (z1 - z0), 4.0);
        ledQ *= uPotenciaLed;
        ledV *= uPotenciaLed;
        vec3 Eled = uLedCol * (uLed * uPotenciaLed * 1.36 / areaLed);
        if (uLed > 0.001) {
          // Cáustica secundaria de la luz reflejada en el envés del agua. Bajo los
          // focos solo se mueve este rebote, no el haz directo que sale de cada lámpara.
          float ondasLed = causticaPiscina(faseBrisa(q.xz, uTime), uTime, profQ, 1.7 * fBrisa);
          Eled *= 1.0 + (min(ondasLed, 3.4) - 1.0) * 0.34 * uCausticas;
        }
        vec3 Lq = alb * (Esol + Ecielo + Emedia * kI / (1.0 - kI)) * INV_PI + alb * (uLedCol * ledQ * 0.28 + Eled / (1.0 - kI));
        Lq += mix(uLedCol, vec3(1.0), 0.52) * discoOn * 3.5;

        // ---- camino por el agua: absorción y luz esparcida
        vec3 Tv = exp(-(${ABS_VISTA} + uTurbio * vec3(5.2, 4.9, 4.6)) * dv);
        vec3 Ebaja = uSolCol * max(uSol.y, 0.0) * mix(1.0, somP, 0.7) + irr;
        // Las partículas devuelven también luz de cielo, sin el tinte de las
        // teselas. El efecto se acumula en los recorridos oblicuos y profundos.
        vec3 Ls = mix(uFondo, vec3(0.34, 0.45, 0.48), 0.33) * (Ebaja * INV_PI * 0.68 + Eled * 0.5);
        Ls = mix(Ls, vec3(0.66, 0.74, 0.66) * Ebaja * INV_PI * 0.75, uTurbio);   // lo que flota esparce casi gris (agua lechosa)
        vec3 Lrefr = (Lq * Tv + Ls * (1.0 - Tv) + uLedCol * ledV * 0.012) * 0.84;   // al salir al aire la radiancia baja (ley n²) y algo se refleja

        if (uFlotP.w > 0.5 && hAro < 0.14 && abs(aro) < 0.265) {
          Lrefr = aroSumergido(Lrefr, T, rf, radio, altoAro, huella, (irr + Emedia * 0.42) * INV_PI + Eled);
        }
        vec3 col = refl * F + Lrefr * (1.0 - F) + esp;
        col *= 1.0 - 0.29 * contacto * exp(-dAro / 0.046);

        // ---- espuma
        float es = 0.0;
        if (uCaida.z > 0.0) {
          vec2 dc = vec2(p.x - uCaida.x, max(abs(p.y - uCaida.y) - uCaida.w, 0.0));
          float dist = length(dc);
          if (dist < 0.58) {
            // La caída arrastra el agua hacia el centro del vaso. Los remolinos
            // salen a ambos lados de la línea de impacto y arrastran burbujas.
            vec2 flujo = vec2(dist - uTime * 0.46, p.y + dc.x * 0.28);
            float remolino = ruido(flujo * vec2(5.2, 7.4));
            float burbuja = ruido(flujo * 32.0 + remolino * 3.4);
            float penacho = 1.0 - smoothstep(0.03, 0.23 + 0.24 * remolino - 0.16 * dc.x, dist);
            float aire = smoothstep(0.16, 0.77, remolino * 0.46 + burbuja * 0.54);
            es += penacho * (0.42 + 0.84 * aire) * uCaida.z;
          }
        }
        if (uOrilla.y > 0.0) { float dx = abs(p.x - uOrilla.x); es += (1.0 - smoothstep(0.0, 0.14, dx)) * 0.7 * (0.45 + 0.55 * ruido(vec2(p.y * 9.0, uTime * 1.5))) * uOrilla.y; }
        // desbordante: espuma en el borde que rebosa; al elegirla (uBorde.z, unos segundos) el agua se va con
        // más fuerza y la franja se ensancha en jirones
        if (uBorde.y > 0.0) {
          float dz = abs(p.y - uBorde.x);
          es += (1.0 - smoothstep(0.0, 0.06 + 0.22 * uBorde.z, dz)) * (0.5 + 0.8 * uBorde.z * (0.4 + 0.6 * ruido(vec2(p.x * 7.0, uTime * 2.5 - dz * 9.0)))) * uBorde.y;
        }
        es += smoothstep(0.12, 0.45, abs(ol.g)) * 0.6 * uHayOlas * (0.5 + 0.5 * ruido(p * 22.0 + uTime * 2.0));
        // chapuzón: en el primer instante, agua blanca de aire en el anillo donde tocó el toro (el pie de la
        // corona); después, una mancha de espuma revuelta que dura 2-3 s y un anillo que se abre y se deshace en
        // jirones; el rebote deja su anillo pequeño
        float tauC = uTime - uChap.w;
        if (tauC > 0.0 && tauC < 8.0) {
          // (ronda 5: la distancia, deformada con el rumbo y en jirones, como el frente de las ondas: sin diana)
          vec2 dpC = p - uChap.xz; float dC0 = length(dpC) + 1e-4; vec2 dirC = dpC / dC0;
          float dC = dC0 * (1.0 + (ruido(dirC * 2.2 + 3.7) - 0.5) * 0.26 + (ruido(dirC * 5.3 + vec2(tauC * 0.3, 0.0)) - 0.5) * 0.12)
            + (ruido(p * 6.0 + 2.0) - 0.5) * 0.06;
          float jir = ruido(p * 13.0 + vec2(tauC * 0.6, 1.3)) * 0.6 + ruido(p * 35.0 - vec2(0.0, tauC * 0.9)) * 0.4;
          float aireado = (1.0 - smoothstep(0.0, 0.1 + 0.25 * tauC, abs(dC - 0.44 - 0.35 * tauC))) * (1.0 - smoothstep(0.15, 0.7, tauC));
          float rC = 0.46 + 0.6 * sqrt(tauC), aC = 0.05 + 0.05 * tauC;
          float anillo = exp(-(dC - rC) * (dC - rC) / (aC * aC)) * exp(-tauC * 0.45);
          float mancha = (1.0 - smoothstep(0.2, 0.72 + 0.16 * tauC, dC)) * (0.95 - 0.12 * tauC) * (1.0 - smoothstep(1.8, 3.0, tauC));
          float tr2 = tauC - 0.68;
          // La distancia firmada es negativa por dentro del anillo y pow con
          // base negativa no está definido en todas las GPU móviles.
          float anillo2 = 0.0;
          if (tr2 > 0.0) {
            float frente = (dC - 0.44 - 0.45 * sqrt(tr2)) / (0.04 + 0.04 * tr2);
            anillo2 = exp(-frente * frente - tr2 * 0.9);
          }
          // La espuma viaja con la cresta, se abre en bolsas y se disuelve en
          // burbujas sueltas. Filtramos la estructura fina al alejar la cámara.
          float aire = 0.83 * aireado + 0.89 * anillo + 0.56 * mancha + 0.54 * anillo2;
          if (aire > 0.008) {
            vec2 frente = dpC - dirC * min(dC0 * 0.46, 0.32 * tauC / (1.0 + tauC));
            float fina = 1.0 - smoothstep(0.003, 0.019, huella);
            float moteado = ruido(frente * 59.0 + jir * 1.25) - 0.5;
            float poro = ruido(frente * 157.0 + vec2(0.0, moteado * 1.45)) - 0.5;
            float densidad = jir + moteado * (0.54 + 0.26 * fina) + poro * 0.70 * fina;
            float flecos = smoothstep(0.26, 0.71, densidad + 0.07 * aire - 0.05 * tauC);
            es += aire * (0.13 + 0.82 * flecos);
          }
        }
        es = clamp(es, 0.0, 1.0);
        vec3 espuma = (uSolCol * max(uSol.y, 0.0) * somP + irr) * INV_PI * 0.82 + uLedCol * uLed * 0.3;
        col = mix(col, espuma, es * 0.85);

        gl_FragColor = vec4(col, uOpac);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  return material;
}
