/* Propuesta 5 · Ambiente de la finca. Las seis pistas son síntesis propia.
   No hay peticiones de audio ni contexto de sonido antes de pulsar el botón. */
import { clamp, suave } from './base.js';

export function crearAmbiente(S) {
  const { doc, html, viaje, camera, U, actual } = S;
  const panel = doc.querySelector('[data-ambiente]');
  const Motor = window.AudioContext || window.webkitAudioContext;
  if (!panel || !Motor || location.protocol === 'file:') return;
  const boton = panel.querySelector('button'), volumen = panel.querySelector('input');
  const marco = S.secConfig.querySelector('.config-hueco');
  const capas = new Map(), pistas = ['piscina', 'mar', 'jardin', 'noche', 'cascada', 'chapuzon'];
  let ctx, salida, preparado, reloj, apagado, golpe = -10;
  let elegido = false, enEscena = true, cargado = false, saliendo = false;
  const audible = () => elegido && enEscena && !doc.hidden && !saliendo && !html.classList.contains('sin-3d');

  // Las duraciones son distintas y cada bucle lleva un solape circular.
  // Los 8 ms de los extremos protegen frente al relleno de algunos decodificadores.
  async function cargar(nombre) {
    if (capas.has(nombre)) return;
    const r = await fetch(new URL('../sonidos/' + nombre + '.mp3', import.meta.url));
    if (!r.ok) throw Error(nombre);
    const audio = await ctx.decodeAudioData(await r.arrayBuffer());
    if (nombre !== 'chapuzon') {
      for (let c=0; c<audio.numberOfChannels; c++) {
        const canal=audio.getChannelData(c), n=Math.round(0.008*audio.sampleRate);
        for (let i=0; i<n; i++) {
          const k=0.5-0.5*Math.cos(Math.PI*i/n);
          canal[i]*=k; canal[canal.length-1-i]*=k;
        }
      }
    }
    const nivel = ctx.createGain();
    nivel.gain.value=0;
    const paneo = ctx.createStereoPanner?.();
    if (paneo) nivel.connect(paneo).connect(salida);
    else nivel.connect(salida);
    capas.set(nombre,{ audio, nivel, paneo });
  }
  function reproducir(nombre, bucle) {
    const { audio, nivel }=capas.get(nombre);
    const nodo=ctx.createBufferSource();
    nodo.buffer=audio; nodo.loop=bucle;
    nodo.connect(nivel); nodo.start();
  }

  // Distancias reales al vaso y a la costa durante los recorridos. Al pasar
  // a obra el agua se oye de nuevo a medida que se llena la piscina.
  function mezclar() {
    if (!cargado || !audible()) return;
    const p=camera.position, m=S.marco;
    const bordeX=clamp(p.x,m.x0,m.x1), bordeZ=clamp(p.z,m.z0,m.z1);
    const distancia=Math.hypot(p.x-bordeX,p.y-m.nivelAgua,p.z-bordeZ);
    const cerca=1-suave(0.15,10,distancia), agua=suave(5.96,6.99,S.faseObra);
    const obra=1-agua, alto=suave(5,16,p.y), costa=suave(S.Z_BORDE-2,S.Z_BORDE+4,p.z);
    const noche=suave(0.13,0.84,U.uNight.value);
    const ras=1-suave(0.2,1.52,p.y-m.nivelAgua);
    const jardin=(1-costa)*(1-ras)*(1-alto*0.68);
    const cascada=agua*Math.max(actual.casc,actual.inf*0.66);
    // Proyección sobre la derecha de la cámara. La panorámica es discreta
    // incluso al girar 180 grados o al pasar al otro lado de un surtidor.
    const derecha=camera.matrixWorld.elements;
    const pan=(x,z)=>clamp(((x-p.x)*derecha[0]+(z-p.z)*derecha[2])/7,-1,1)*0.27;
    const ahora=ctx.currentTime;
    function dar(nombre,nivel,lado) {
      const c=capas.get(nombre);
      c.nivel.gain.setTargetAtTime(nivel,ahora,0.41);
      c.paneo?.pan.setTargetAtTime(lado,ahora,0.29);
    }
    dar('piscina',agua*(0.1+0.58*cerca+0.32*ras)*(1-cascada*0.26)*(1-0.29*noche),pan(0,m.cz));
    dar('mar',(0.28+0.52*costa+0.22*alto)*(1-0.41*ras)*(1-0.22*obra),0.17*derecha[2]);
    dar('jardin',(0.12+0.49*jardin)*(1-noche)*(1-obra*0.29),pan(-6,-9));
    dar('noche',(0.22+0.34*jardin)*noche,pan(5,-9));
    dar('cascada',cascada*(0.16+0.38*cerca+0.18*costa),pan(0,actual.casc>0.5?m.z0:m.z1));
  }
  function actualizar() {
    volumen.style.setProperty('--p',volumen.value+'%');
    const activo=audible();
    boton.setAttribute('aria-pressed',String(elegido));
    boton.title=elegido?'Silenciar ambiente':'Activar sonido ambiental';
    volumen.hidden=!elegido;
    if (!ctx) return;
    clearTimeout(apagado);
    if (activo) {
      if (ctx.state!=='running') ctx.resume().catch(errorAudio);
      if (cargado) {
        mezclar();
        if (!reloj) reloj=setInterval(mezclar,100);
      }
    } else {
      clearInterval(reloj); reloj=null;
      const parar=()=>{ if (!audible() && ctx.state==='running') ctx.suspend().catch(()=>{}); };
      if (doc.hidden || saliendo) parar();
      else apagado=setTimeout(parar,390);
    }
    const valor=activo && cargado ? 0.48*Number(volumen.value)/100 : 0;
    salida.gain.setTargetAtTime(valor,ctx.currentTime,activo?0.17:0.048);
  }
  function errorAudio() {
    elegido=false;
    actualizar();
    boton.title='No se pudo iniciar el sonido. Pulsa para reintentar';
    boton.querySelector('span').textContent='Reintentar';
  }
  boton.addEventListener('click',async()=>{
    elegido=!elegido;
    if (!elegido) { actualizar(); return; }
    try {
      if (!ctx) {
        ctx=new Motor({latencyHint:'playback'});
        salida=ctx.createGain(); salida.gain.value=0;
        salida.connect(ctx.destination);
      }
      // El desbloqueo del navegador debe ocurrir en el propio gesto, antes del fetch.
      boton.querySelector('span').textContent='Sonido';
      actualizar();
      if (!cargado) {
        boton.setAttribute('aria-busy','true');
        preparado ||= Promise.all(pistas.map(cargar)).then(()=>{
          for (const nombre of pistas) if (nombre!=='chapuzon') reproducir(nombre,true);
          capas.get('chapuzon').nivel.gain.value=0.39;
          cargado=true;
        });
        await preparado;
        actualizar();
      }
    } catch { preparado=null; errorAudio(); }
    finally { boton.removeAttribute('aria-busy'); }
  });
  volumen.addEventListener('input',actualizar);
  doc.addEventListener('aqf:chapuzon',()=>{
    if (!cargado || !audible() || S.RM || S.reloj.congelado || ctx.currentTime-golpe<2.8) return;
    golpe=ctx.currentTime;
    reproducir('chapuzon',false);
  });
  // Al ocultar la pestaña se suspende también el reloj de las pistas.
  doc.addEventListener('visibilitychange',actualizar);
  window.addEventListener('pagehide',()=>{ saliendo=true; actualizar(); });
  window.addEventListener('pageshow',()=>{ saliendo=false; actualizar(); });
  doc.addEventListener('aqf:3d-respaldo',actualizar);

  // La botonera siempre queda en el espacio de la imagen. Se aparta de
  // la hoja del configurador al abrirse en vertical y de la barra de contacto.
  let pedido=false;
  function situar() {
    pedido=false;
    const fin=viaje.getBoundingClientRect().bottom;
    const dentro=fin>Math.min(260,innerHeight*0.4);
    if (enEscena!==dentro) { enEscena=dentro; actualizar(); }
    panel.hidden=!dentro;
    if (!dentro) return;
    const movil=innerWidth<900;
    const hueco=marco.getBoundingClientRect();
    const arranque=movil && hueco.top<innerHeight*0.62 && hueco.bottom>162;
    const margen=movil?68:12;
    const abajo=Math.max(margen,innerHeight-fin+12,arranque?innerHeight-hueco.bottom+10:0);
    panel.style.bottom='calc('+Math.round(abajo)+'px + env(safe-area-inset-bottom))';
  }
  function pedir() { if (!pedido) { pedido=true; requestAnimationFrame(situar); } }
  window.addEventListener('scroll',pedir,{passive:true});
  window.addEventListener('resize',pedir);
  doc.addEventListener('aqf:3d-listo',pedir);
  if (window.ResizeObserver) new ResizeObserver(pedir).observe(marco);
  situar();
  actualizar();
}
