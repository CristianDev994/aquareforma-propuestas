/* Cabos, calas y roca caliza de la costa. Unidades en metros.
   La batimetría del mar se toma de las mismas mallas que dibujan las dos orillas. */
import * as THREE from 'three';
import { abollar, aleatorio, C, clamp, GLSL_COMUN, GLSL_NIEBLA_PARS, ruido2, suave } from './base.js';

const MAR = -42;
const bulto = x => Math.exp(-x*x);
const ruido = (x,z) => ruido2(x,z) - 0.5;

// Sección transversal de la costa. Alternar roca dura y blanda deja ensenadas bajas
// de arena entre las puntas de roca, con las grietas orientadas a lo largo de cada cabo.
function altura(x, z, este) {
  const u = Math.abs(x);
  const curva = 20*ruido(u/68,z/38)+9*ruido(u/24,z/15)+4.8*ruido(u/6,z/7);
  const d = u+curva, s = este ? d + 93 : d;
  const punta = este ? bulto((d-207)/65) : bulto((d-421)/64);
  const espolon = este ? bulto((d-310)/47) : bulto((d-311)/47);
  const roca = clamp(0.13 + punta + 0.83*espolon + 0.39*ruido(s/52,7), 0, 1);
  const delta = 11*ruido(s/28,z/58) + 4*ruido(s/9,z/18) + 1.8*ruido(s/4,z/7);
  const orilla = este ? 87 + 121*punta + 70*espolon : 110 + 181*punta + 75*espolon;
  const fondo = orilla + delta - z;
  const pliegue = ruido(s/23 + z/63, z/39);
  const base = suave(este ? 113 : 188, este ? 156 : 270, d) * suave(este ? 371 : 588, este ? 323 : 494, d);
  const arena = 0.19 * Math.min(fondo, 24);
  const pared = suave(-3, 11+9*roca, fondo) * (1.8 + 11*roca + 6*pliegue);
  const pinar = suave(12, 116, fondo) * (15 + 8*punta + 15*ruido(s/61,z/55) + 10*pliegue);
  const surco = suave(0, 18, fondo) * (3.4*ruido(s/6,z/9) + 1.7*ruido(s/3,z/4));
  const escarpe = suave(-8, 3, fondo) * roca * (3.6 * pliegue + 2.5 * ruido(s/3.2,z/5));
  // El borde interior de los cabos se entierra en la ladera común de la finca.
  // Sin el solape, una arista vertical sobresalía del césped en los planos bajos.
  return MAR - 9 + base * suave(0, 48, z) * (9 + arena + pared + pinar + surco + escarpe - 0.32*roca + Math.min(fondo,0)*0.32);
}

function materialCabo(S) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.94, color: 0xffffff });
  // La fotografía de tierra ya está en memoria para el talud. Usamos sólo
  // su luminancia, proyectada en los tres planos para que no se estire en los tajos.
  const grano = { value: null }, listo = { value: 0 };
  if (S.nivel >= 2) S.pbr.cargar('tierra', '512').then((t) => {
    if (t?.map) { grano.value = t.map; listo.value = 1; S.despertar(); }
  });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uGranoCala = grano;
    sh.uniforms.uMapaCala = listo;
    sh.uniforms.uNieblaAnillo = S.U.uNieblaAnillo;
    sh.uniforms.uAnilloOn = S.U.uAnilloOn;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCostaL; varying vec3 vNorteL; varying float vContactoL;
        #ifndef USE_INSTANCING
          attribute float sombraL;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 costaL = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          costaL = instanceMatrix * costaL;
          vContactoL = 0.64+0.36*smoothstep(-0.4,0.65,position.y);
        #else
          vContactoL = sombraL;
        #endif
        vCostaL = (modelMatrix*costaL).xyz;
        vNorteL = inverseTransformDirection(transformedNormal, viewMatrix);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCostaL; varying vec3 vNorteL; varying float vContactoL;
        uniform sampler2D uGranoCala;
        uniform float uMapaCala;
        float sedimento(vec3 p, vec3 n) {
          vec3 a = n*n;
          vec3 s = texture(uGranoCala,p.zy).rgb*a.x
                 + texture(uGranoCala,p.xz).rgb*a.y
                 + texture(uGranoCala,p.xy).rgb*a.z;
          return mix(1.0,clamp(dot(s,vec3(0.2126,0.7152,0.0722))/0.1104,0.18,2.1),uMapaCala);
        }
      ` + GLSL_COMUN + GLSL_NIEBLA_PARS)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 caraL = normalize(cross(dFdx(vCostaL),dFdy(vCostaL)));
        vec3 nL = normalize(mix(normalize(vNorteL),caraL,0.23));
        float poroL = sedimento(vCostaL*vec3(0.069,0.135,0.082),nL);
        float roturaL = sedimento(vCostaL.zxy*vec3(0.028,0.025,0.049),nL.zxy);
        float hL = vCostaL.y + 42.0;
        vec2 stL = vec2(vCostaL.x+0.58*vCostaL.z, vCostaL.z-vCostaL.x*0.41 - 1.25*hL);
        float grano = ruido((vCostaL.xz - hL*vec2(0.47, 0.12))*3.72);
        float gL = ruido(stL*0.63) * 0.46 + ruido(stL*1.52)*0.31 + grano*0.23;
        float grisL = 0.34*ruido(stL * 0.13) + 0.32*ruido(vCostaL.xy * 0.119) + 0.17*roturaL;
        float caliza = 1.0-smoothstep(0.36,0.94,nL.y+0.45*(grisL-0.5)+0.4*(gL-0.5));
        float arena = (1.0-smoothstep(1.0,5.6,hL+gL*1.8))*(1.0-caliza);
        #ifdef ROCA_SUELTA
          caliza = 1.0;
          arena = 0.0;
        #endif
        float plano = hL + 0.16*stL.x + 1.1*grisL + 0.86*gL;
        float veta = 1.0-smoothstep(0.05, 0.42, abs(fract(plano/2.5)-0.5));
        veta *= 1.0-smoothstep(0.4,1.8,fwidth(plano));
        float monte = smoothstep(0.26,0.58,ruido(stL * 0.068)*0.48+grisL*0.21+gL*0.31);
        vec3 matorral = mix(vec3(0.24,0.21,0.13),vec3(0.039,0.086,0.036),monte);
        float fisura = smoothstep(0.008,0.15,abs(ruido(stL*0.21+gL*0.21)-0.58));
        vec3 piedra = mix(vec3(0.155,0.12,0.105),vec3(0.68,0.57,0.43),grisL) * (1.0-0.45*veta) * (0.59+0.56*fisura);
        vec3 terreno = mix(matorral, piedra, caliza);
        terreno = mix(terreno, vec3(0.76,0.62,0.41),arena);
        float mojado = smoothstep(-0.15,1.3,hL+gL*0.65);
        diffuseColor.rgb *= terreno * (0.35+1.24*gL) * (0.59+0.41*mojado)
          * (0.58+0.42*poroL) * (0.71+0.29*roturaL) * vContactoL;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        normal = normalize(mat3(viewMatrix)*(nL+vec3(gL-0.5,0.16*(poroL-1.0),0.54*(grisL-0.5))));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= 1.16 + 1.35*caliza;`)
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
        float espesor = 1.0-exp(-length(vCostaL-cameraPosition)*0.00029);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, nieblaRumbo(vCostaL, fogColor), espesor);
      #endif`);
  };
  mat.customProgramCacheKey = () => 'aqf-penasco-2';
  return mat;
}

export function materialPiedra(S) {
  const cascajo = materialCabo(S);
  cascajo.defines = { ROCA_SUELTA: 1 };
  return cascajo;
}

// Copas lejanas recortadas contra el cielo. Cada árbol mide de 3 a 7 m y ocupa pocos
// píxeles. La cara inferior oscura y los brotes de distinto verde separan los rodales.
export function copaPino(ligero) {
  const r = aleatorio(312), pos = [], color = [], nor = [], idx = [];
  // El tronco entra en la ladera. La copa se abre hacia fuera en grupos
  // de acículas de distinta altura. Las ramas bajas quedan en penumbra.
  const tronco = new THREE.CylinderGeometry(0.035,0.075,1.9,5,1,true)
    .translate(0,0.13,0).rotateZ(-0.12);
  const brote = new THREE.IcosahedronGeometry(1,0);
  function parte(g,x0,y0,z0,radio,alto,f) {
    const p=g.attributes.position, n=g.attributes.normal, inicio=pos.length/3;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      const k = f===0 ? 1 : 0.94+0.46*ruido(2.4*x+x0*7,3.8*z+y*3);
      pos.push(x0+x*radio*k,y0+y*alto*k,z0+z*radio*k);
      // Normal radial continua del brote. Las caras planas se distinguían
      // en los contraluces de la ladera incluso a más de cien metros.
      if (f) nor.push(x+x0*0.68,y+0.48,z+z0*0.68);
      else nor.push(n.getX(i),n.getY(i),n.getZ(i));
      const brillo = f*(0.62+0.44*y);
      if(f) color.push(brillo,brillo,brillo);
      else color.push(0.68,0.29,0.36);
    }
    if(g.index) for(const j of g.index.array) idx.push(inicio+j);
    else for(let j=0;j<p.count;j++) idx.push(inicio+j);
  }
  parte(tronco,0,0,0,1,1,0);
  parte(brote,0.13,1.27,0,0.75,0.55,1.52);
  const n=ligero?4:6;
  for(let j=0;j<n;j++){
    const a=6.283*j/n + 0.3*r(), d=0.39+0.42*r();
    parte(brote,0.12+Math.cos(a)*d,0.82+r()*0.49,Math.sin(a)*d,0.46+r()*0.36,0.32+r()*0.32,0.84+0.68*r());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setIndex(idx);
  return g;
}

// El detalle costero se ve a varios cientos de metros. Unimos las piezas de
// cada silueta en una sola malla, con un color por cara y sin texturas nuevas.
function figura(S, nombre, modelar) {
  const pos = [], col = [];
  function cara(a,b,c,tono,d) {
    pos.push(...a,...b,...c);
    for(let i=0;i<3;i++) col.push(tono.r,tono.g,tono.b);
    if(d) cara(a,c,d,tono);
  }
  function pieza(g,tono) {
    const p = g.index ? g.toNonIndexed().attributes.position : g.attributes.position;
    for(let i=0;i<p.count;i++) {
      pos.push(p.getX(i),p.getY(i),p.getZ(i));
      col.push(tono.r,tono.g,tono.b);
    }
  }
  modelar(cara,pieza);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:0.87});
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= 2.45;')
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0-exp(-vFogDepth*0.00027));
      #endif`);
  };
  mat.customProgramCacheKey = () => 'aqf-detalle-costa';
  const m = new THREE.Mesh(g,mat);
  m.name = nombre;
  m.layers.set(1);
  S.scene.add(m);
  return m;
}

// Torre almenara troncocónica, como las que se alzan sobre los cabos de la Axarquía.
const TORRE_X=-405, TORRE_Z=265;
function atalaya(S) {
  const torre = figura(S,'Torre del cabo',(cara,pieza)=>{
    const r=aleatorio(1960), cal=C('#E3C293'), piedra=C('#A67D59'), sombra=C('#3A3029');
    const radio = h=>3.86-0.123*h;
    const punto = (a,h,s=0)=>[(radio(h)+s)*Math.cos(a),h,(radio(h)+s)*Math.sin(a)];
    for(let i=-12;i<22;i++) {
      const h=i*0.45, da=Math.PI*2/28;
      for(let j=0;j<28;j++) {
        const a=(j+0.5*(i&1))*da;
        const tono = piedra.clone().lerp(cal,r()).multiplyScalar(0.52+0.59*suave(-1,2.1,h));
        cara(punto(a,h),punto(a,h+0.45),punto(a+da,h+0.45),tono,punto(a+da,h));
      }
    }
    function anillo(r1,r2,h,y,t) {
      pieza(new THREE.CylinderGeometry(r2,r1,h,32).translate(0,y+h/2,0),t);
    }
    anillo(2.78,2.98,0.31,9.52,piedra);
    anillo(2.98,2.98,0.18,9.83,cal);
    anillo(2.82,2.81,0.95,10.01,cal.clone().multiplyScalar(0.77));
    anillo(2.9,2.92,0.2,10.96,cal);
    // Acceso elevado, arco y dos saeteras laterales.
    for(const a of [-0.88,0.54,-2.36]) {
      const ancho=a===-0.88?0.21:0.089, h=a===-0.88?6.25:7.08;
      cara(punto(a-ancho,h,0.09),punto(a-ancho,8,0.09),punto(a+ancho,8,0.09),sombra,punto(a+ancho,h,0.09));
      cara(punto(a-ancho,8,0.09),punto(a,8+ancho*2.7,0.09),punto(a+ancho,8,0.09),sombra);
    }
    pieza(new THREE.BoxGeometry(1.38,1.52,1.7).translate(-1.34,11.44,0.3),piedra);
    pieza(new THREE.BoxGeometry(1.7,0.19,1.95).translate(-1.34,12.22,0.3),cal);
  });
  torre.position.set(TORRE_X,altura(TORRE_X,TORRE_Z,false),TORRE_Z);
}

// Carena con manga máxima a popa del mástil, regala y dos paños curvos.
function velero(S, fondeado) {
  return figura(S,fondeado?'Fondeo':'Velero',(cara,pieza)=>{
    const casco=C('#F4F4EF'), franja=C('#1B3B50'), cabo=C('#B6B4AE');
    const perfil=[[-5,1.08],[-4,1.55],[-2,1.88],[0.8,1.74],[3.3,1.04],[5.6,0.06]];
    const costado=([x,z],lado,h)=>[x-(1-h)*0.46,h+0.012*x*x,z*lado*(0.78+0.22*h)];
    for(let i=1;i<perfil.length;i++) {
      const a=perfil[i-1],b=perfil[i];
      for(const k of [-1,1]) {
        for(const [h,h2,c] of [[-0.72,0.56,casco],[0.56,0.82,franja],[0.82,1.03,casco]]) {
          cara(costado(a,k,h),costado(b,k,h),costado(b,k,h2),c,costado(a,k,h2));
        }
      }
      cara(costado(a,-1,1.03),costado(a,1,1.03),costado(b,1,1.03),casco,costado(b,-1,1.03));
    }
    pieza(new THREE.BoxGeometry(4.5,0.7,2.15).translate(-0.49,1.21,0),casco);
    pieza(new THREE.BoxGeometry(3.92,0.28,2.19).translate(-0.67,1.35,0),franja);
    pieza(new THREE.CylinderGeometry(0.10,0.155,12.5,5).translate(0.75,7.6,0),cabo);
    pieza(new THREE.BoxGeometry(5.2,fondeado?0.54:0.16,0.27).translate(-1.83,2.55,0),fondeado?franja:cabo);
    if(fondeado) return;
    function vela(u,v,mayor) {
      const w=1-v, s=Math.sin(Math.PI*u);
      return mayor ? [0.46-w*4.74*u,2.63+10.98*v+0.21*u*w,w*(1.84*u+0.61*s)] :
        [1.01+w*(4.45-4.9*u),1.51+10.94*v+1.24*u*w,w*(2.18*u+0.87*s)];
    }
    for(const mayor of [false,true]) {
      for(let j=0;j<8;j++) {
        const t=C(mayor?'#FFF6D8':'#F7FCFF').multiplyScalar(1.32-0.12*(j%2));
        for(let i=0;i<6;i++) {
          const u=i/6,v=j/8;
          const a=vela(u,v,mayor),b=vela(u+1/6,v,mayor),c=vela(u,v+1/8,mayor);
          cara(a,b,c,t);
          if(j<7) cara(b,vela(u+1/6,v+1/8,mayor),c,t);
        }
      }
    }
  });
}

// Dos gaviotas en planeo a distintas alturas. Mantener el batido en la
// articulación del ala y retardar las primarias respecto al hombro.
function gaviota(S, i) {
  const ave=figura(S,'Gaviota',(cara,pieza)=>{
    const blanco=C('#F8F5EC'), gris=C('#D3D7DC'), punta=C('#313638');
    pieza(new THREE.SphereGeometry(1,8,5).scale(0.23,0.07,0.068),blanco);
    pieza(new THREE.SphereGeometry(0.063,6,4).translate(0.19,0.054,0),blanco);
    pieza(new THREE.ConeGeometry(0.023,0.11,5).rotateZ(-Math.PI/2).translate(0.29,0.045,0),C('#E4A243'));
    cara([-0.13,0,0],[-0.31,0.022,-0.096],[-0.31,0.022,0.096],blanco);
    for (const k of [-1,1]) {
      const secciones=[[0,0,0.103,-0.14],[0.2,0.088,0.129,-0.144],
        [0.39,0.089,0.114,-0.096],[0.56,0.032,0.041,-0.099],[0.718,-0.024,-0.13,-0.156]];
      for (let j=1;j<secciones.length;j++){
        const [z,y,x,b]=secciones[j-1], [Z,Y,X,B]=secciones[j];
        cara([x,y,k*z],[X,Y,k*Z],[B,Y-0.032,k*Z],j===4?punta:gris,[b,y-0.032,k*z]);
      }
    }
  });
  const p=ave.geometry.attributes.position, reposo=p.array.slice();
  ave.geometry.computeBoundingSphere();
  ave.geometry.boundingSphere.radius+=0.3;
  return t=>{
    ave.visible=S.U.uNight.value<0.7;
    if(!ave.visible) return;
    const a=4.37+(t-8)*(0.098+i*0.008)+i*0.19;
    const x=-89+67*Math.cos(a)-i*9, z=141+68*Math.sin(a)+i*7;
    ave.position.set(x,12.3+4.8*Math.sin(a*2+0.67)+i*3.5,z);
    ave.rotation.set(-0.15+0.21*Math.sin(a*3+0.74*i),-a-Math.PI/2,0.066*Math.cos(a*2+0.67),'YXZ');
    const impulso=suave(0.61,0.94,Math.sin(t*0.64+i*3.4));
    for(let n=0;n<reposo.length;n+=3){
      const v=Math.abs(reposo[n+2]);
      if(v<0.12) continue;
      const giro=0.58*impulso*Math.sin(17*t-1.42*v)+0.041*Math.cos(t*2.7+i);
      p.array[n+1]=reposo[n+1]+v*Math.sin(giro);
      p.array[n+2]=reposo[n+2]*Math.cos(giro);
    }
    p.needsUpdate=true;
  };
}

function navegacion(S) {
  const vela=velero(S,false), fondeo=velero(S,true);
  const aves=[gaviota(S,0),gaviota(S,1)];
  fondeo.scale.setScalar(0.75);
  const rumbo = S.U.uDerrota.value;
  const ancla = S.U.uFondeo.value;
  S.animarLitoral = t=>{
    // Recorrido cerrado, siempre al sur de la línea de rompientes. La velocidad
    // tangente da el rumbo de la proa y la dirección de la estela en el agua.
    const a=0.0058*(t-8), s=Math.sin(a), c=Math.cos(a);
    const x=-427+245*s+50*(1-c), z=323+80*s+195*(1-c);
    const ang=Math.atan2(80*c+195*s,245*c+50*s);
    rumbo.set(x,z,Math.cos(ang),Math.sin(ang));
    vela.position.set(x,MAR+0.11*Math.sin(t*1.17)+0.05*Math.cos(t*2.3),z);
    vela.rotation.set(0.091+0.03*Math.sin(t*1.5),-ang,0.019*Math.cos(1.13*t),'YXZ');
    fondeo.position.set(123+2*Math.cos(t*0.08),MAR+0.09*Math.sin(t*1.37),255+Math.sin(t*0.12));
    ancla.set(fondeo.position.x,fondeo.position.z);
    fondeo.rotation.set(0.037*Math.sin(t*1.8),0.48+0.26*Math.sin(t*0.08),0.022*Math.cos(1.37*t),'YXZ');
    for(const volar of aves) volar(t);
  };
  S.animarLitoral(0);
}

export function follajeLejano() {
  const hoja = new THREE.MeshStandardMaterial({roughness:1, vertexColors:true});
  hoja.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPino;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPino = (instanceMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPino;\n'+GLSL_COMUN)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 punto = vPino.xz + vPino.y*vec2(0.84,-0.75);
        float brote = ruido(punto*2.15)*0.64 + ruido(punto*5.2)*0.36;
        if(brote < 0.27) discard;
        diffuseColor.rgb *= 0.12+1.75*brote;`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= 1.58;')
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0-exp(-vFogDepth*0.00033));
      #endif`);
  };
  hoja.customProgramCacheKey=()=> 'aqf-pinar-cala';
  return hoja;
}

export function crearLitoral(S) {
  atalaya(S);
  navegacion(S);
  const { scene, calidad, nivel } = S, ligero = calidad.movil || nivel<2;
  const cal = materialCabo(S), copa = copaPino(ligero);
  const cascajo = materialPiedra(S);
  const hoja = follajeLejano();
  // Fragmentos angulosos de un mismo estrato, erosionados en la base.
  const roca = abollar(new THREE.IcosahedronGeometry(1,1),0.32,394), p = roca.attributes.position;
  for(let i=0; i<p.count; i++) {
    const x=p.getX(i), z=p.getZ(i), y=p.getY(i);
    p.setXYZ(i, x+0.28*y, Math.min(0.64,y)+0.23*x+0.2*ruido(x*1.8,z*3), z-0.25*x);
  }
  roca.computeVertexNormals();

  for (const este of [false,true]) {
    const a=este?90:-610, b=este?390:-166, largo=este?258:312;
    const paso=ligero?3.5:2, nx=Math.ceil((b-a)/paso), nz=Math.ceil(largo/paso);
    const geo = new THREE.PlaneGeometry(b-a,largo,nx,nz);
    geo.rotateX(-Math.PI/2);
    geo.translate((a+b)/2,0,largo/2);
    const v=geo.attributes.position;
    for(let i=0;i<v.count;i++) v.setY(i,altura(v.getX(i),v.getZ(i),este));
    geo.computeVertexNormals();
    const sombras = new Float32Array(v.count).fill(1);
    geo.setAttribute('sombraL',new THREE.BufferAttribute(sombras,1));
    const m = new THREE.Mesh(geo,cal);
    scene.add(m);
    m.layers.set(1);
    if(este) S.caboEste=m;
    else S.cabo=m;

    const r=aleatorio(este ? 8004:7205), pinares=[], piedras=[];
    // Se plantan en vértices del perfil real. Evitar la arena y las paredes verticales.
    for(let j=0; j<v.count; j++) {
      const x=v.getX(j), y=v.getY(j), z=v.getZ(j);
      if(z<52 || y<MAR-4.1) continue;
      const radio=Math.hypot(x-TORRE_X,z-TORRE_Z);
      if(radio<8) {
        sombras[j]=0.22+0.78*suave(3.2,8,radio);
        continue;
      }
      const ny=geo.attributes.normal.getY(j);
      if(y < MAR+10.1 && ny < 0.986 && r()<0.74) {
        const e=1.1+r()*2.75;
        piedras.push([x,y-0.73,z,e,0.58*e+r()*2.5,0.82*e,r()*1.25]);
      }
      if(y<MAR+6 || ny<0.43 || ruido2(x/24,z/18)+r()*0.42<0.52 || r()>(ligero?0.62:0.29)) continue;
      const tam=(0.76+1.93*r())*(0.62+0.38*ny);
      const c=C(r()<0.5?'#667339':'#435D30').multiplyScalar(0.58+r()*0.91);
      pinares.push([x,y-0.11*tam,z,tam*1.12,(0.68+0.52*r())*tam,tam,r()*6.28,c]);
      sombras[j]=0.28;
      for (const k of [j-1,j+1,j-nx-1,j+nx+1]) {
        if(k>=0 && k<v.count) sombras[k]=Math.min(sombras[k],0.87-0.09*tam);
      }
    }
    function agrupar(g,mat,lista) {
      if(!lista.length) return;
      const o=new THREE.Object3D(), grupo=new THREE.InstancedMesh(g,mat,lista.length);
      lista.forEach(([x,y,z,sx,sy,sz,giro,c],i)=>{
        o.position.set(x,y,z);
        o.scale.set(sx,sy,sz);
        o.rotation.y=giro;
        o.updateMatrix();
        grupo.setMatrixAt(i,o.matrix);
        if(c) grupo.setColorAt(i,c);
      });
      grupo.layers.set(1);
      grupo.computeBoundingSphere();
      scene.add(grupo);
    }
    agrupar(copa,hoja,pinares);
    agrupar(roca,cascajo,piedras);
  }
}
