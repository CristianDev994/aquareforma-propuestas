/* Propuesta 5 · Vivienda del fondo del jardín. Coordenadas en metros antes
   del giro de la casa. La fachada mira hacia −X, de izquierda a derecha crece Z. */
import * as THREE from 'three';
import { glsl } from 'aqf3d';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, aleatorio } from './base.js';
import { crearTejados } from './tejado.js';
import { amueblar } from './salon.js';

export function construirVivienda(S, casa) {
  const { mat, std, U } = S, rnd = aleatorio(928);
  const movil = S.calidad.movil || S.nivel < 2;
  const lotes = new Map(), pintura = std({ vertexColors: true, roughness: 0.79 });
  pintura.customProgramCacheKey = () => 'piedra-villa-1';
  pintura.onBeforeCompile = sh => {
    sh.uniforms.nocheCasa = U.uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 sitio;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nsitio=position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 sitio; uniform float nocheCasa;\n' + glsl('hash','ruidoValor'))
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (sitio.y>3.105 && sitio.y<3.131) {
          vec2 barro = sitio.xz / 0.33;
          vec2 borde = min(fract(barro),1.-fract(barro));
          vec2 huella = max(fwidth(barro),vec2(0.001));
          vec2 junta = 1.-smoothstep(vec2(0.),huella+0.013,borde);
          float tam = 1.-smoothstep(0.04,0.5,max(huella.x,huella.y));
          float variacion = 0.84+0.31*ruidoValor(floor(barro)*4.3);
          diffuseColor.rgb *= mix(1.,variacion*(1.-0.3*max(junta.x,junta.y)),tam);
        }
        if (sitio.y<0.121) {
          vec2 b = vec2(sitio.x-6.8,abs(sitio.z+11.31)-3.27);
          float pilar = 0.52+0.48*smoothstep(0.17,0.56,length(b));
          float pared = 0.61+0.39*smoothstep(0.0,0.68,10.0-sitio.x);
          // Juntas de 4 mm en continuo. El filtro conserva el ancho aparente
          // del mortero aunque los píxeles sean más grandes que la junta.
          vec2 uv = (sitio.xz-vec2(6.196,-15.31))/vec2(0.634,0.779);
          vec2 ancho = max(fwidth(uv),vec2(0.001));
          vec2 centro = abs(fract(uv+0.5)-0.5);
          vec2 s = (1.-smoothstep(vec2(0.),ancho*0.68+0.004,centro))*min(vec2(1.),0.008/ancho);
          float tam = 1.-smoothstep(.07,.55,max(ancho.x,ancho.y));
          float junta = 1.-0.49*max(s.x,s.y)*tam;
          vec2 bloque = floor(uv)*1.62;
          float veta = ruidoValor(sitio.xz*vec2(3.1,9.3)+bloque) + 0.4*ruidoValor(sitio.xz*83.0);
          float caliza = (0.802+0.18*ruidoValor(bloque)+0.15*veta);
          float macetas = min(length(sitio.xz-vec2(7.84,-8.13)),length(sitio.xz-vec2(8.27,-14.85)));
          float base = 0.41+0.59*smoothstep(0.09,0.51,macetas);
          diffuseColor.rgb *= mix(1.,caliza,tam)*pilar*pared*junta*base;
        } else if (vColor.g>vColor.r*1.12 && vColor.g>0.04) {
          // Variación de la pintura verde con el sol y pequeñas vetas.
          vec2 veta = vec2(sitio.x+sitio.z,sitio.y);
          diffuseColor.rgb *= 0.89+0.14*ruidoValor(veta*1.9)+0.08*ruidoValor(veta*vec2(7.,141.));
        }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        vec3 lejos = sitio - vec3(10.2,0.8,-11.2);
        lejos.z *= 0.48;
        float hacia = 1.-smoothstep(2.9,3.8,abs(sitio.z+11.2));
        float luz = 0.45/(0.92+dot(lejos,lejos));
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,0.53,0.24)*luz*hacia*smoothstep(0.15,0.89,nocheCasa);`);
  };
  const forja = std({ color: '#303631', roughness: 0.53, metalness: 0.48 });
  const interior = std({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  const cal = mat.revoco.clone();
  // La cal comparte los mapas PBR y la luz de los faroles con el jardín.
  // Los rincones y los vuelos ven menos bóveda celeste incluso en sombra.
  cal.customProgramCacheKey = () => 'cal-villa-1';
  cal.onBeforeCompile = function (sh, r) {
    mat.revoco.onBeforeCompile.call(this, sh, r);
    sh.uniforms.nocheCasa = U.uNight;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float nocheCasa;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        {
          vec3 p = vec3(-vMundoR.z-26.5, vMundoR.y, vMundoR.x-7.5);
          float h = (p.y > 3.14) ? 6.04-p.y : 3.1-p.y;
          float vuelo = 0.46 + 0.54*smoothstep(-0.02,0.54,h);
          float paso = smoothstep(-0.28,0.42,min(p.z+14.76,-7.55-p.z));
          float porche = paso * (1.-smoothstep(2.85,3.04,p.y)) * (1.-smoothstep(0.,0.8,abs(p.x-10.0)));
          float esquina = 1.-smoothstep(0.,0.48,length(vec2(p.z+7.55,p.x-10.)));
          float base = smoothstep(0.,0.56,min(p.y,abs(p.y-3.1)+0.08));
          reflectedLight.indirectDiffuse *= vuelo * (0.72+0.28*base) * (1.-0.49*porche) * (1.-0.38*esquina);
          float l = min(abs(p.z+14.72),abs(p.z+7.88));
          float baja = length(vec3(p.x-10., p.y-1.96, min(l,abs(p.z+19.11))));
          float alta = length(vec3(p.x-11.85,p.y-4.92,min(abs(p.z+15.48),abs(p.z+12.12))));
          float dist = min(baja,alta);
          totalEmissiveRadiance += vec3(1.,0.51,0.19)*smoothstep(0.25,0.86,nocheCasa)
            * (0.006+0.17/(1.+12.*dist*dist)+0.027*porche);
        }`);
  };
  interior.customProgramCacheKey = () => 'sala-1';
  interior.onBeforeCompile = sh => {
    sh.uniforms.nocheCasa = U.uNight;
    sh.uniforms.horaLino = U.uTime;
    sh.uniforms.brisaCasa = S.brisaCasa;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 posCuarto; uniform float horaLino, brisaCasa;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (position.y<2.66 && position.x>10.32 && position.x<10.5 && position.z<-8.1 && position.z>-14.31) {
          float ola = sin(1.58*horaLino+position.z*2.15+position.y*0.68);
          float brisa = (1.-smoothstep(.2,2.52,position.y))*brisaCasa;
          transformed.x += brisa*(.046+.041*ola+.019*sin(2.84*horaLino+position.z));
          transformed.z += brisa*.036*ola;
        }
        posCuarto=transformed;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float nocheCasa; varying vec3 posCuarto;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        // Luz difusa desde la corredera. De noche varía de una estancia a otra.
        float vano = smoothstep(0.0,0.8,min(abs(posCuarto.y-0.15),abs(posCuarto.y-3.1)));
        float salon = step(-14.35,posCuarto.z)*step(posCuarto.z,-8.12)*step(posCuarto.y,2.77);
        float arriba = step(3.,posCuarto.y);
        float cuarto = floor((posCuarto.z+18.84)/3.36);
        float uso = mix(0.44+0.38*salon,0.12+0.62*step(0.5,cuarto),arriba);
        float rebote = 0.53+0.47*vano;
        float noche = smoothstep(0.15,0.87,nocheCasa);
        float distancia = length(posCuarto-vec3(11.83,2.054,-10.97));
        reflectedLight.indirectDiffuse *= 0.65*rebote;
        reflectedLight.indirectSpecular *= 0.24;
        float borde = smoothstep(0.,0.9,min(min(-8.14-posCuarto.z,posCuarto.z+14.28),2.71-posCuarto.y));
        vec3 luzSala = vec3(0.068,0.064,0.054)*(1.+0.59*salon*borde);
        luzSala += vec3(.064,.061,.053)*salon*smoothstep(2.51,2.61,posCuarto.y);
        vec3 lampara = vec3(0.7,0.37,0.135)*(uso+salon/(0.7+distancia*distancia));
        totalEmissiveRadiance += diffuseColor.rgb * mix(luzSala,lampara,noche) * rebote * (1.-0.16*salon*(1.-borde));`);
  };
  S.brisaCasa = { value: S.RM ? 0 : 1 };
  // La veta recorre cada pieza de madera a lo largo, incluso en los
  // tornapuntas inclinados. Atenuar la fibra fina en planos generales.
  const madera = std({ color: '#93633E', roughness: 0.74 });
  madera.customProgramCacheKey = () => 'vigas-aceitadas-1';
  madera.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 veta;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nveta=uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 veta;\n' + glsl('hash','ruidoValor'))
      .replace('#include <color_fragment>', `#include <color_fragment>
        float r = ruidoValor(veta*vec2(1.7,8.0));
        float yM = veta.y + 0.018*r;
        float nM = ruidoValor(vec2(veta.x*2.7,yM*76.));
        float mM = ruidoValor(vec2(veta.x*6.9,yM*305.));
        diffuseColor.rgb *= 0.79+0.38*r+(0.43*nM-0.215)*(1.-smoothstep(0.006,0.04,fwidth(yM)))
          +(0.28*mM-0.14)*(1.-smoothstep(0.002,0.008,fwidth(yM)));`);
  };
  const transformacion = new THREE.Matrix4();
  function situar(x = 0, z = 0, giro = 0) {
    transformacion.makeRotationY(giro).setPosition(x, 0, z);
  }
  function pieza(g, m, tinte) {
    if (typeof m === 'string') { tinte = m; m = pintura; }
    if (tinte) {
      const c = C(tinte), colores = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colores.length; i += 3) c.toArray(colores, i);
      g.setAttribute('color', new THREE.BufferAttribute(colores, 3));
    }
    if (!lotes.has(m)) lotes.set(m, []);
    lotes.get(m).push(g.applyMatrix4(transformacion));
  }
  function caja(d, h, a, m, x, y, z, giro = 0, tinte) {
    // Chaflán de la carpintería exterior donde se ve de cerca.
    const bisel = !movil && m===madera && Math.min(d,h,a)>0.1;
    const g = bisel ? new S.RBG(d,h,a,1,0.009) : new THREE.BoxGeometry(d,h,a);
    if (!g.index) g.setIndex(Array.from({ length:g.attributes.position.count },(_,i)=>i));
    if (m === madera) {
      const { uv, position: p } = g.attributes, eje = d>h && d>a ? 0 : h>a ? 1 : 2;
      for (let i=0; i<p.count; i++) {
        const u=p.getComponent(i,eje);
        uv.setXY(i,u+x+z,p.getX(i)+p.getY(i)+p.getZ(i)-u+y+z);
      }
    }
    if (giro) g.rotateZ(giro);
    pieza(g.translate(x,y,z), m, tinte);
  }
  const fondo = (d,h,a,c,x,y,z) => caja(d,h,a,interior,x,y,z,0,c);
  function aplique(x,y,z) {
    caja(0.05,0.24,0.11,forja,x-0.022,y,z);
    caja(0.13,0.235,0.13,mat.faroLuz,x-0.118,y,z);
    for (const l of [-1,1]) {
      caja(0.205,0.039,0.19,forja,x-0.115,y+l*0.135,z);
      caja(0.019,0.235,0.017,forja,x-0.184,y,z+l*0.066);
    }
  }
  // Lino algo fruncido en la barra y suelto en el bajo. Separado del vidrio
  // para que el paralaje, las jambas y la carpintería oculten los pliegues.
  function visillo(u, lado, ancho, y0, y1, recogido) {
    const n = movil ? 10 : 30, g = new THREE.PlaneGeometry(1,1,n,4);
    const p = g.attributes.position, fase = rnd() * 6;
    for (let i=0; i<p.count; i++) {
      const t = p.getX(i)+0.5, v = p.getY(i)+0.5;
      const onda = Math.sin(t*26+fase+0.25*Math.sin(v*4+t*7));
      const vuelo = t * ancho * (1.13-0.19*v-recogido*Math.sin(3.6*v));
      p.setXYZ(i,0.41+0.044*onda+0.03*Math.sin(3.4*v+fase),
        y0+v*(y1-y0)+0.012*onda, u+lado*vuelo);
    }
    g.computeVertexNormals();
    pieza(g,interior, rnd()<0.45 ? '#E6D8BC' : '#FFF3D7');
  }
  // Los postigos ocupan el mismo vano al cerrarse. Las palas de madera
  // pintada se inclinan sobre su eje largo y dejan ver su propio canto.
  function contraventanas(u, ancho, y0, y1) {
    const h = y1-y0, y=(y1+y0)/2, a=ancho/2;
    const pared = transformacion.clone();
    for (const lado of [-1,1]) {
      const z=u+lado*(ancho/2+0.05+a/2);
      // Abren sobre el pernio de la jamba. Alguna hoja se queda entreabierta,
      // de modo que no todos los huecos dan la misma sombra.
      const bisagra = z-lado*a/2;
      const giro = y0>3 && u<-16 && lado<0 ? 0.64 : u===-5.325 && lado>0 ? 0.39 : 0.04;
      transformacion.copy(pared).multiply(new THREE.Matrix4().makeTranslation(-0.09,0,bisagra))
        .multiply(new THREE.Matrix4().makeRotationY(-lado*giro))
        .multiply(new THREE.Matrix4().makeTranslation(0.09,0,-bisagra));
      caja(0.045,h,a,'#28443F',-0.049,y,z);
      for (const l of [-1,1]) {
        caja(0.069,h,0.066,'#63887C',-0.076,y,z+l*(a-0.066)/2);
        caja(0.065,0.081,a-0.128,'#5B8074',-0.076,y+l*(h-0.081)/2,z);
        caja(0.022,0.056,0.16,forja,-0.119,y+l*(h/2-0.17),z-lado*(a/2-0.06));
      }
      caja(0.064,0.085,a-0.127,'#5E8273',-0.08,y,z);
      const n = Math.round((h/2-0.12)/(movil ? 0.138 : 0.084)), paso=(h/2-0.12)/n;
      for (let i=0; i<2*n; i++) {
        const yy = y0+0.08+paso*(i+0.5)+(i>=n?0.08:0);
        caja(0.03,paso*1.03,a-0.132,i%4===0?'#547A6E':'#577E71',-0.086,yy,z,-0.47);
      }
    }
    transformacion.copy(pared);
  }
  function hueco([u,ancho,y0,y1,tipo]) {
    const h=y1-y0, y=(y1+y0)/2, a=u-ancho/2, b=u+ancho/2;
    if (tipo==='entrada') {
      caja(0.17,h,ancho,'#48372C',0.17,y,u);
      for (let i=0;i<8;i++) caja(0.05,h-0.18,(ancho-0.16)/8-0.005,madera,0.07,y,a+0.08+(i+0.5)*(ancho-0.16)/8);
      caja(0.12,0.08,ancho,forja,0.085,y0+0.06,u);
      caja(0.03,0.23,0.069,forja,0.046,1.14,b-0.23);
      caja(0.09,0.035,0.15,'#BFA16B',0.01,1.19,b-0.285);
      caja(0.92,0.15,ancho+0.45,mat.piedraCamino,-0.275,0.076,u);
      for (const z of [a-0.43,b+0.43]) aplique(0,1.96,z);
      return;
    }
    const salon=tipo==='salon', balcon=tipo==='balcon', paso=salon||balcon;
    const hojas = salon ? 4 : 2;
    const perfil = paso ? '#434641' : '#DCD1B9';
    // El estar tiene dos hojas centrales corridas detrás de las laterales.
    for (const l of [-1,1]) {
      caja(0.115,h,0.055,perfil,0.19,y,u+l*(ancho-0.055)/2);
      caja(0.127,0.06,ancho,perfil,0.19,y+l*(h-0.06)/2,u);
      if (salon) caja(0.019,0.012,ancho,'#A9A295',0.11+l*0.055,y0+0.062,u);
    }
    const tam=ancho/hojas;
    for (let i=0;i<hojas;i++) {
      const z = a+tam*(i+0.5)+(salon ? [0,-0.87,1.37,0][i] : 0);
      const d = salon && (i===1 || i===2) ? 0.136 : 0.205;
      pieza(new THREE.PlaneGeometry(tam-0.036,h-0.087).rotateY(-Math.PI/2).translate(d,y,z),mat.cristal);
      for (const l of [-1,1]) caja(0.055,h-0.089,0.037,perfil,d,y,z+l*(tam-0.037)/2);
      if (!salon) {
        caja(0.054,0.03,tam,perfil,d,y+0.18*h,z);
        if (balcon) caja(0.078,0.13,tam,perfil,d,y0+0.1,z);
      }
    }
    if (paso) {
      const asa = salon ? u-0.92 : u+0.041;
      caja(0.045,0.29,0.023,forja,0.081,y0+1.09,asa);
      caja(0.36,0.038,ancho+0.08,'#B6A88D',0.107,y0-0.018,u);
    } else {
      caja(0.41,0.065,ancho+0.17,'#A86B48',0.045,y0-0.034,u);
      caja(0.38,0.04,ancho+0.1,cal,0.052,y0-0.084,u);
    }
    if (tipo==='ventana' || balcon) contraventanas(u,ancho,y0,y1);
    // El cerramiento deja habitaciones con profundidad real. En las
    // ventanas menores, cortinaje y pared de fondo se ven en escorzo.
    const fondoX=salon ? 5.12 : 1.03;
    fondo(0.07,h+0.2,ancho+0.2, salon?'#CDBDA4':'#705C49',fondoX,y,u);
    for (const l of [-1,1]) {
      fondo(fondoX-0.25,h+0.16,0.04,'#AC9275',(fondoX+0.25)/2,y,u+l*(ancho/2+0.052));
      fondo(fondoX-0.25,0.04,ancho+0.14,l<0?'#AC9277':'#C9B89D',(fondoX+0.25)/2,y+l*(h/2+0.021),u);
      const anchoTela = salon ? (l<0?1.43:0.91) : ancho*(0.2+0.24*rnd());
      visillo(u+l*(ancho/2+0.02),-l,anchoTela,y0+0.018,y1+0.015,0.04+rnd()*0.22);
    }
  }
  // Cada fachada se construye en el mismo sistema, con profundidad positiva
  // hacia dentro. Los laterales de cada hueco son cantos físicos de 28 cm.
  function pared(x,z,giro,u0,u1,y0,y1,huecos) {
    situar(x,z,giro);
    function tramo(a,b,inf,sup) {
      if (b-a<0.001 || sup-inf<0.001) return;
      caja(0.28,sup-inf,b-a,cal,0.14,(inf+sup)/2,(a+b)/2);
      if (inf<=0.01 && sup>0.34) {
        caja(0.041,0.34,b-a,'#C6B89F',-0.019,0.155,(a+b)/2);
        caja(0.052,0.036,b-a,'#D6C9B5',-0.024,0.335,(a+b)/2);
      }
    }
    let izq=u0;
    for (const datos of huecos) {
      const [u,a,inf,sup]=datos;
      tramo(izq,u-a/2,y0,y1);
      tramo(u-a/2,u+a/2,y0,inf);
      tramo(u-a/2,u+a/2,sup,y1);
      hueco(datos);
      izq=u+a/2;
    }
    tramo(izq,u1,y0,y1);
    situar();
  }
  const ventana = u => [u,1.42,0.91,2.52,'ventana'];
  const lateral = u => [u,1.28,1.01,2.48,'lateral'];
  const frances = u => [u,1.37,3.135,5.48,'balcon'];
  pared(10,0,0,-19.9,-7.55,-0.08,2.87,[ventana(-17.05),[-11.2,6,0.16,2.62,'salon']]);
  pared(8.4,0,0,-7.55,-3.1,-0.08,3.1,[ventana(-5.325)]);
  pared(0,-3.1,Math.PI/2,8.68,18.27,-0.08,3.1,[ventana(11.57),ventana(15.87)]);
  pared(0,-19.9,-Math.PI/2,-18.27,-10.28,-0.08,2.87,[lateral(-16.1),lateral(-12.4)]);
  pared(18.55,0,Math.PI,3.1,19.9,-0.08,2.87,[lateral(5.2),lateral(8.6),[11.35,1.28,0.16,2.49,'entrada'],lateral(14.1),lateral(17.65)]);
  for (let i=0;i<6;i++) caja(0.525,0.08,1.52,mat.piedraCamino,19.51+i*0.56,-0.009,-11.35);
  caja(9.87,3.18,0.28,cal,13.615,1.51,-7.41);
  caja(10.15,0.23,4.45,cal,13.475,2.985,-5.325);
  caja(8.55,0.23,13.0,cal,14.275,2.985,-13.4);
  // Solado del balcón continuo y el canto con su goterón.
  caja(2.08,0.045,12.53,'#BA8660',10.832,3.107,-13.69);
  caja(0.22,0.14,12.48,cal,9.906,3.02,-13.72);
  caja(0.06,0.03,12.48,'#B2A38A',9.87,2.931,-13.72);
  pared(11.85,0,0,-19.3,-8.3,3.1,6.04,[frances(-17.16),frances(-13.8),frances(-10.44)]);
  for (const lado of [-1,1]) {
    const z=lado<0?-19.3:-8.3;
    pared(0,z,lado*Math.PI/2,lado<0?-18.27:12.13,lado<0?-12.13:18.27,3.1,6.04,
      [[lado*15.05,1.39,3.98,5.48,'ventana']]);
  }
  pared(18.55,0,Math.PI,8.3,19.3,3.1,6.04,[10.4,13.8,17.2].map(u=>[u,1.21,4.03,5.46,'lateral']));
  for (const z of [-19.11,-14.72,-7.88]) aplique(10,1.96,z);
  for (const z of [-15.48,-12.12]) aplique(11.85,4.92,z);

  // Recogida de pluviales en el costado de la cubierta baja, abrazaderas
  // a fachada y dos codos para salvar el vuelo del alero.
  const tubo = (a,b,r,color) => {
    const inicio = new THREE.Vector3(...a), fin = new THREE.Vector3(...b);
    const dir=fin.clone().sub(inicio), medio=inicio.lerp(fin,0.5);
    const g=new THREE.CylinderGeometry(r,r,dir.length()+0.015,movil?6:10);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize()));
    pieza(g.translate(medio.x,medio.y,medio.z),color);
  };
  tubo([8.02,3.107,-2.654],[18.91,3.095,-2.654],0.067,'#835C43');
  for (const x of [8.78,18.16]) {
    tubo([x,3.09,-2.654],[x,2.91,-2.654],0.053,'#79573F');
    tubo([x,2.91,-2.654],[x,2.64,-3.01],0.046,'#805D43');
    tubo([x,2.64,-3.01],[x,-0.02,-3.01],0.043,'#976C50');
    for (const y of [0.43,1.45,2.52]) {
      caja(0.035,0.03,0.108,forja,x,y,-3.049);
      tubo([x,y-0.012,-3.01],[x,y+0.012,-3.01],0.048,forja);
    }
  }

  // Barandilla de hierro de 1,05 m. Los extremos de fábrica encastran el
  // pasamanos. El zócalo de barro recoge el agua por delante de la cornisa.
  function reja(x,z,largo,giro) {
    situar(x,z,giro);
    const n = Math.round(largo/(movil ? 0.146 : 0.113));
    caja(0.054,0.049,largo,forja,0,4.157,largo/2);
    for (const y of [3.25,4.04]) caja(0.034,0.027,largo,forja,0,y,largo/2);
    for (let i=0;i<=n;i++) {
      const pilar = i%10===0 || i===n;
      const d = pilar ? 0.045 : 0.019;
      caja(d,pilar ? 1.02 : 0.895,d,forja,0,pilar?3.635:3.691,largo*i/n);
    }
    situar();
  }
  reja(9.997,-19.58,11.67,0);
  for (const lado of [-19.58,-7.91]) {
    reja(9.997,lado,1.93,Math.PI/2);
    caja(0.285,1.053,0.285,cal,10.013,3.636,lado);
    caja(0.35,0.057,0.35,'#C99472',10.013,4.176,lado);
    caja(0.26,1.04,0.88,cal,11.965,3.625,lado);
    caja(0.3,0.055,0.925,'#B87B55',11.965,4.172,lado);
  }
  // Pavimento de losas calizas de 63 × 78 cm y peldaño de llegada al camino.
  caja(3.77,0.16,7.76,'#92826E',8.115,-0.006,-11.43);
  caja(3.804,0.05,7.79,'#CFBFA4',8.098,0.095,-11.415);
  caja(0.38,0.082,2.1,mat.piedraCamino,6.03,0.014,-11.5);
  // Pórtico a 2,55 m, sobre dos basas de caliza. Tirantes de las esquinas
  // y cabios con cola que apoyan tanto en la viga como en el durmiente.
  for (const l of [-1,1]) {
    const z=-11.31+l*3.27;
    caja(0.4,0.105,0.4,'#C6B9A5',6.8,0.171,z);
    caja(0.32,0.316,0.32,cal,6.8,0.38,z);
    caja(0.355,0.066,0.355,'#CBBB9E',6.8,0.564,z);
    caja(0.226,0.068,0.226,forja,6.8,0.62,z);
    caja(0.205,2.03,0.205,madera,6.8,1.628,z);
    pieza(new THREE.BoxGeometry(0.15,0.8,0.145).rotateX(-l*Math.PI/4).translate(6.8,2.37,z-l*0.328),madera);
    caja(0.78,0.14,0.148,madera,7.15,2.39,z,Math.PI/4);
    caja(0.24,0.08,0.29,madera,6.8,2.62,z);
    for (const y of [0.79,2.54]) caja(0.022,0.035,0.035,forja,6.695,y,z);
  }
  caja(0.194,0.237,7.22,madera,6.8,2.77,-11.31);
  caja(0.153,0.177,7.16,madera,9.936,2.8,-11.31);
  for (let i=0;i<14;i++) {
    const z=-14.58+6.54*i/13;
    caja(3.72,0.161,0.107,madera,8.17,2.965,z);
    caja(0.03,0.041,0.041,forja,6.697,2.775,z);
  }
  for (let i=0;i<25;i++) caja(0.076,0.048,7.03,madera,6.5+i*0.141,3.068,-11.31);
  for (const [material,partes] of lotes) {
    const malla = new THREE.Mesh(mergeGeometries(partes), material);
    malla.castShadow = material!==mat.cristal && material!==mat.faroLuz;
    malla.receiveShadow = material!==mat.cristal;
    casa.add(malla);
    partes.forEach(g=>g.dispose());
  }
  crearTejados(S,casa);
  amueblar(S,casa);
}
