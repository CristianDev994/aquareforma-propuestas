/* ==========================================================================
   Aquareforma · Propuesta 5 · escena 3D · optica.js
   Lámina de agua con óptica física, por sombreado analítico (lo que el encargo llama «sombreado analítico
   equivalente»; ver la decisión en docs/analisis-3d/progreso-05.md). Por cada píxel de la lámina:
   - Normal: brisa analítica (oleajePiscina, base.js) + simulación de ondas (olas.js) o, sin ella, los
     anillos analíticos de la v1.
   - Reflejo: el reflejo plano (reflejo.js; coronación, sombrilla, palmeras, casa) sobre el entorno HDR del
     cielo (el mismo cubo que ilumina la escena), con el Fresnel de Schlick para el IOR 1,333 (F0 = 0,02).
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

/* Absorción (1/m) en el camino de la luz y en el de la vista (más fuerte: incluye lo que el agua esparce
   fuera del rayo). Rojo mucho más que azul: de ahí el turquesa. Del orden del agua limpia (rojo ≈ 0,3-0,4,
   verde ≈ 0,06, azul ≈ 0,02 1/m) con algo más de verde y azul por el cloro y lo que flota. */
const ABS_LUZ = 'vec3(0.36, 0.075, 0.05)', ABS_VISTA = 'vec3(0.46, 0.11, 0.075)';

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
    uFocosOn: { value: 0 },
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
    uOrilla: { value: new THREE.Vector4(0, 0, 0, 0) }, uBorde: { value: new THREE.Vector4(0, 0, 0, 0) },
    // agua turbia al llenar (polvo y restos de obra) que la depuración aclara (obra.js, fase 6)
    uTurbio: { value: 0 },
    uChap: { value: new THREE.Vector4(0, 0, 0, -100) }   // chapuzón del flotador: centro (x, lámina, z) e instante (chapuzon.js)
  };
  const pasos = S.nivel >= 2 ? 10 : 6;
  const material = new THREE.ShaderMaterial({
    name: 'aguaAQF', uniforms: u,
    defines: { PASOS: pasos },
    vertexShader: 'varying vec3 vPos; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform float uTime, uNight, uLed, uOpac, uDetalle, uCausticas, uSoloAlfa, uTurbio;
      uniform vec3 uSol, uSolCol, uTinte, uLedCol, uFlot, uFondo;
      uniform samplerCube uEntorno;
      uniform vec4 uPisc, uProf, uBordes;
      uniform vec3 uLeds[4], uFocos[4]; uniform float uFocosOn; uniform vec4 uLedOn;
      uniform vec3 uPeldMin[3], uPeldMax[3];
      uniform sampler2D uOlas; uniform float uHayOlas;
      uniform sampler2D uCaus; uniform vec4 uCausDom; uniform float uHayCaus;
      uniform sampler2D uReflejo; uniform mat4 uReflejoMat; uniform float uHayReflejo;
      uniform sampler2DShadow uSombra; uniform mat4 uSombraMat; uniform vec4 uSombraP;
      uniform vec4 uOndas[3]; uniform vec4 uCaida, uOrilla, uBorde, uFlotP, uChap;
      varying vec3 vPos;
      ${GLSL_COMUN}
      ${GLSL_PERFIL}
      ${GLSL_GRESITE}
      const float PI_A = 3.14159265, INV_PI = 0.31830989;

      // anillos analíticos de la v1 (sin simulación): chapuzones, vaivén del flotador y cascada
      float alturaAnillos(vec2 p) {
        float t = uTime, h = 0.0;
        for (int i = 0; i < 3; i++) { vec4 o = uOndas[i]; float e = t - o.z;
          if (e > 0.0 && e < 5.0) { float d = distance(p, o.xy); float fr = e * 1.7;
            h += sin(d * 13.0 - e * 10.0) * exp(-abs(d - fr) * 1.8) * exp(-e * 0.8) * o.w * 0.05; } }
        float df = distance(p, uFlot.xy); h += sin(df * 20.0 - t * 4.5) * 0.003 * exp(-df * 3.0) * uFlot.z;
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
      float sombraFlot(vec3 w) {
        if (uFlotP.w < 0.5 || uSol.y < 0.05) return 1.0;
        vec3 c = w + uSol * ((uFlotP.y - w.y) / uSol.y);
        float d = abs(length(c.xz - uFlotP.xz) - 0.36);
        return mix(0.1, 1.0, smoothstep(0.085, 0.145, d));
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
        float tA = 0.0, tB = -1.0;
        for (int i = 1; i <= PASOS; i++) {
          float t = tW * float(i) / float(PASOS);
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
          tH = 0.5 * (tA + tB);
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
      float aoEsquina(float d) { return d < 0.012 ? 1.0 : 1.0 - 0.32 * exp(-d / 0.22); }

      void main() {
        if (uSoloAlfa > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec2 p = vPos.xz;
        float fBrisa = 0.35 + 0.65 * uDetalle;

        // ---- normal de la lámina
        vec2 g = oleajePiscina(p, uTime, 1.0).yz * fBrisa;
        vec2 uvO = (p - uPisc.xz) / (uPisc.yw - uPisc.xz);
        vec4 ol = texture(uOlas, uvO);
        g += ol.ba * uHayOlas;
        if (uHayOlas < 0.5) {
          float e = 0.025, h0 = alturaAnillos(p);
          g += vec2(alturaAnillos(p + vec2(e, 0.0)) - h0, alturaAnillos(p + vec2(0.0, e)) - h0) / e;
        }
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vPos);
        float nv = max(dot(n, V), 1e-3);
        float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);

        // ---- reflejo: plano (si lo hay) sobre el entorno
        vec3 R = reflect(-V, n); R.y = abs(R.y);
        vec3 env = textureLod(uEntorno, R, 0.35 + 1.2 * (1.0 - uDetalle)).rgb;
        vec4 cr = uReflejoMat * vec4(vPos + R * 4.0, 1.0);
        vec4 pr = texture(uReflejo, clamp(cr.xy / cr.w, vec2(0.001), vec2(0.999)));
        vec3 refl = mix(env, pr.rgb + env * (1.0 - pr.a), uHayReflejo);

        // ---- destello del sol (GGX) con su sombra
        float somP = sombraSol(vPos + vec3(0.0, 0.03, 0.0)) * sombraFlot(vPos);
        vec3 H = normalize(V + uSol);
        float nl = max(dot(n, uSol), 0.0);
        float Fh = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
        vec3 esp = uSolCol * ggxD(max(dot(n, H), 0.0), 0.055) * Fh * nl * 0.25 / max(nv, 0.15) * somP;
        esp = min(esp, vec3(48.0));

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
        float somQ = sombraSol(ps + vec3(0.0, 0.03, 0.0)) * sombraFlot(ps);
        // cáusticas: mapa por malla (el punto de pared se lleva por el rayo de sol hasta el suelo virtual)
        vec3 X = q;
        if (nq.y < 0.5) {
          float t = 0.0;
          for (int i = 0; i < 3; i++) { vec3 Y = q + rs * t; t = (q.y + profundidadG(clamp(Y.x, x0, x1), uProf.xyz)) / sy; }
          X = q + rs * max(t, 0.0);
        }
        float cauMalla = min(texture(uCaus, (X.xz - uCausDom.xy) * uCausDom.zw).r, 14.0);
        float dentro = smoothstep(-0.03, 0.03, min(min(ps.x - x0, x1 - ps.x), min(ps.z - z0, max(z1, uBordes.w) - ps.z)));
        float cauAna = uCausticas > 0.5 ? causticaPiscina(ps.xz, uTime, sS, 2.6 * fBrisa) : 1.0;
        cauAna = mix(1.0, cauAna, clamp(1.0 - length(fwidth(ps.xz)) * 5.0, 0.0, 1.0));   // sin centelleo a lo lejos
        float cau = uHayCaus > 0.5 ? cauMalla : dentro * cauAna;
        cau = mix(cau, 1.0, uTurbio * 0.85);   // en agua turbia la luz se difumina antes de enfocarse
        // pulso de cáusticas del chapuzón: un anillo de luz que corre por el fondo y se apaga
        float tauP = uTime - uChap.w;
        if (tauP > 0.0 && tauP < 3.0) {
          float dP = distance(ps.xz, uChap.xz), rP = 0.45 + 1.5 * tauP, aP = 0.16 + 0.12 * tauP;
          cau *= 1.0 + 1.8 * exp(-(dP - rP) * (dP - rP) / (aP * aP)) * exp(-tauP * 1.3);
        }
        vec3 trS = exp(-(${ABS_LUZ} + uTurbio * 1.4) * sS);
        vec3 Esol = uSolCol * max(dot(nq, -rs), 0.0) * somQ * cau * trS * 0.97 * step(0.0, uSol.y);
        // luz del cielo: la que entra por la ventana de Snell, menos en las paredes y en las esquinas
        vec3 irr = textureLod(uEntorno, vec3(0.0, 1.0, 0.0), 5.0).rgb * PI_A;
        float profQ = max(uProf.w - q.y, 0.0);
        float hF = q.y + profundidadG(clamp(q.x, x0, x1), uProf.xyz);
        float ao = aoEsquina(q.x - x0) * aoEsquina(x1 - q.x) * aoEsquina(q.z - z0) * aoEsquina(z1 - q.z) * aoEsquina(hF);
        ao = im.tipo > 2.5 ? 1.0 : ao;
        vec3 Ecielo = irr * (0.5 + 0.5 * nq.y) * exp(-${ABS_LUZ} * profQ * 1.25) * gr.ao * ao * 0.93;
        // focos LED (de noche): luz que cae con la distancia en agua algo turbia
        // focos LED: cada uno con su brillo (uLedOn), que se encienden uno tras otro
        vec3 led = vec3(0.0);
        float disco = 0.0, discoOn = 0.0;
        for (int i = 0; i < 4; i++) {
          vec3 L = uLeds[i] - q; float d2 = dot(L, L);
          led += uLedOn[i] * uLedCol * (0.25 + 0.75 * max(dot(nq, normalize(L)), 0.0)) / (1.0 + d2 * 2.2);
          float di = 1.0 - smoothstep(0.075, 0.095, distance(q, uFocos[i]));
          disco = max(disco, di); discoOn = max(discoOn, di * uLedOn[i]);
        }
        disco *= uFocosOn; discoOn *= uFocosOn;
        vec3 alb = mix(gr.color, vec3(0.82), disco);
        vec3 Lq = alb * (Esol + Ecielo) * INV_PI + alb * (led * 0.85 + uLedCol * 0.06 * uLed) + uLedCol * discoOn * 9.0;

        // ---- camino por el agua: absorción y luz esparcida
        float dv = distance(q, vPos);
        vec3 Tv = exp(-(${ABS_VISTA} + uTurbio * vec3(5.2, 4.9, 4.6)) * dv);
        vec3 Ebaja = uSolCol * max(uSol.y, 0.0) * mix(1.0, somP, 0.7) + irr;
        vec3 medio = 0.5 * (q + vPos), ledM = vec3(0.0);
        for (int i = 0; i < 4; i++) { vec3 L = uLeds[i] - medio; ledM += uLedOn[i] * uLedCol / (1.0 + dot(L, L) * 1.6); }
        vec3 Ls = uFondo * Ebaja * INV_PI * 0.7 + uFondo * ledM * 0.12 + uLedCol * uLed * 0.02;
        Ls = mix(Ls, vec3(0.66, 0.74, 0.66) * Ebaja * INV_PI * 0.75, uTurbio);   // lo que flota esparce casi gris (agua lechosa)
        vec3 Lrefr = (Lq * Tv + Ls * (1.0 - Tv)) * 0.84;   // al salir al aire la radiancia baja (ley n²) y algo se refleja

        vec3 col = refl * F + Lrefr * (1.0 - F) + esp;

        // ---- espuma
        float es = 0.0;
        if (uCaida.z > 0.0) {
          vec2 dc = vec2(p.x - uCaida.x, max(abs(p.y - uCaida.y) - uCaida.w, 0.0));
          es += (1.0 - smoothstep(0.0, 0.32, length(dc))) * (0.45 + 0.55 * ruido(p * 18.0 + uTime * 3.0)) * uCaida.z;
        }
        if (uOrilla.y > 0.0) { float dx = abs(p.x - uOrilla.x); es += (1.0 - smoothstep(0.0, 0.14, dx)) * 0.7 * (0.45 + 0.55 * ruido(vec2(p.y * 9.0, uTime * 1.5))) * uOrilla.y; }
        // desbordante: espuma en el borde que rebosa; al elegirla (uBorde.z, unos segundos) el agua se va con
        // más fuerza y la franja se ensancha en jirones
        if (uBorde.y > 0.0) {
          float dz = abs(p.y - uBorde.x);
          es += (1.0 - smoothstep(0.0, 0.06 + 0.22 * uBorde.z, dz)) * (0.5 + 0.8 * uBorde.z * (0.4 + 0.6 * ruido(vec2(p.x * 7.0, uTime * 2.5 - dz * 9.0)))) * uBorde.y;
        }
        es += smoothstep(0.12, 0.45, abs(ol.g)) * 0.6 * uHayOlas * (0.5 + 0.5 * ruido(p * 22.0 + uTime * 2.0));
        // chapuzón: espuma revuelta donde cayó y un anillo que se abre y se deshace en jirones
        float tauC = uTime - uChap.w;
        if (tauC > 0.0 && tauC < 8.0) {
          float dC = distance(p, uChap.xz);
          float rC = 0.46 + 0.6 * sqrt(tauC), aC = 0.05 + 0.05 * tauC;
          float anillo = exp(-(dC - rC) * (dC - rC) / (aC * aC)) * exp(-tauC * 0.5);
          float centro = (1.0 - smoothstep(0.15, 0.62 + 0.12 * tauC, dC)) * exp(-tauC * 0.9);
          float jir = ruido(p * 13.0 + vec2(tauC * 0.6, 1.3)) * 0.6 + ruido(p * 35.0 - vec2(0.0, tauC * 0.9)) * 0.4;
          es += (anillo * 1.1 + centro * 0.9) * smoothstep(0.3, 0.72, jir + 0.18 - 0.05 * tauC);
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
