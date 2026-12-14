/* Propuesta 5 · Obras reales (obras.html): lo propio de esta página. Lo común (menú, visor de fotos y vídeos) lo
   arranca js/main.js, igual que en la portada.
   1. El agua de la portada (agua.js): fotos reales bajo agua que responde al ratón o al dedo.
   2. La maqueta 3D de las fases (maqueta.js, con three): se pide al acercarse a la sección y su progreso lo marca el
      desplazamiento por los pasos. Si no hay WebGL, o el equipo no puede, quedan los textos y las fotos.
   3. Las galerías: las teselas se dan la vuelta al entrar en pantalla, como piezas de gresite, y se filtran por grupo.
   Movimiento reducido: agua quieta, maqueta por fases completas y teselas sin giro. */
import { crearAgua } from './agua.js';

const doc = document, html = doc.documentElement;
const reducido = html.classList.contains('rm') || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const $ = (s, r = doc) => r.querySelector(s);
const $$ = (s, r = doc) => Array.from(r.querySelectorAll(s));
const suave = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/* ---------------------------------------------------------------- 1. el agua */
function agua() {
  const sec = $('[data-agua]');
  if (!sec) return;
  const pista = $('[data-agua-pista]', sec);
  crearAgua(sec, {
    reducido,
    alListo() {
      sec.classList.add('con-agua');
      if (pista && !reducido) {
        pista.textContent = matchMedia('(hover: hover)').matches ? 'Pasa el ratón por el agua. ' : 'Toca el agua. ';
        pista.hidden = false;
      }
    },
    alRendirse() {
      sec.classList.remove('con-agua');
      if (pista) pista.hidden = true;
    },
  });
}

/* ---------------------------------------------------------------- 2. la maqueta de las fases */
function fases() {
  const sec = $('#fases'), cont = $('[data-maqueta]');
  if (!sec || !cont || !('IntersectionObserver' in window)) return;
  const pasos = $$('[data-fase]', sec);
  const num = $('[data-fase-num]', cont), nombre = $('[data-fase-nombre]', cont), barra = $$('.montaje-barra li', cont);
  const nombres = pasos.map((p) => $('h3', p).textContent);
  let maqueta = null, pedida = false;

  function quitar() {
    maqueta = null;
    cont.hidden = true;
    sec.classList.remove('con-maqueta');
  }
  function cargar() {
    if (pedida) return;
    pedida = true;
    cont.hidden = false;
    sec.classList.add('con-maqueta');
    medir();
    import('./maqueta.js')
      .then((m) => m.crearMaqueta(cont, { reducido, alRendirse: quitar }))
      .then((mq) => {
        if (!mq) { quitar(); return; }
        maqueta = mq;
        ultimo = -1;
        pedir();
      })
      .catch(quitar);
  }
  const io = new IntersectionObserver((ent) => {
    if (ent.some((e) => e.isIntersecting)) { io.disconnect(); cargar(); }
  }, { rootMargin: '1000px 0px' });
  io.observe(sec);

  // Cada paso es un tramo de la maqueta: empieza cuando su borde de arriba cruza la línea (62 % de la pantalla)
  // y la fase queda completa cuando ha cruzado algo más de la mitad del paso.
  let tops = [], altos = [];
  function medir() {
    const y = window.scrollY;
    tops = pasos.map((p) => p.getBoundingClientRect().top + y);
    altos = pasos.map((p) => p.offsetHeight);
  }
  function progreso() {
    const linea = window.scrollY + window.innerHeight * 0.62;
    let p = 0;
    for (let i = 0; i < pasos.length; i++) {
      if (linea < tops[i]) break;
      const f = (linea - tops[i]) / Math.max(1, altos[i]);
      p = i + (reducido ? (f > 0.02 ? 1 : 0) : suave(f / 0.55));
    }
    return p;
  }
  let ultimo = -1, pendiente = 0;
  function actualizar() {
    pendiente = 0;
    if (cont.hidden) return;
    const p = progreso();
    if (Math.abs(p - ultimo) < 0.0004) return;
    ultimo = p;
    if (maqueta) maqueta.progreso(p);
    const i = Math.min(pasos.length - 1, Math.max(0, Math.ceil(p - 0.001) - 1));
    num.textContent = i < 8 ? `Fase ${i + 1}` : 'Y al final';
    nombre.textContent = nombres[i];
    barra.forEach((b, k) => b.style.setProperty('--q', Math.max(0, Math.min(1, p - k)).toFixed(3)));
    pasos.forEach((paso, k) => paso.classList.toggle('activa', k === i));
  }
  function pedir() { if (!pendiente) pendiente = requestAnimationFrame(actualizar); }
  window.addEventListener('scroll', pedir, { passive: true });
  let espera = 0;
  window.addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(() => { medir(); ultimo = -1; pedir(); }, 150); });
  // las fotos de los pasos cambian la altura al cargar
  window.addEventListener('load', () => { medir(); ultimo = -1; pedir(); });
}

/* ---------------------------------------------------------------- 3. galerías: teselas y filtros */
function galerias() {
  $$('[data-teselas]').forEach((lista) => {
    const sec = lista.closest('section');
    const items = $$('.tesela', lista);
    items.forEach((it, i) => it.style.setProperty('--tono', String(186 + ((i * 37) % 22))));

    // Una ola: se dan la vuelta por orden de posición, de arriba a la izquierda hacia abajo a la derecha
    function ola(grupo) {
      const pos = grupo.map((it) => { const r = it.getBoundingClientRect(); return { it, k: r.top * 0.9 + r.left * 0.55 }; });
      const min = Math.min(...pos.map((x) => x.k));
      pos.forEach(({ it, k }) => {
        it.style.setProperty('--retraso', Math.min(900, Math.round((k - min) * 0.55)) + 'ms');
        it.classList.add('vista');
      });
    }
    let io = null;
    if (!reducido && 'IntersectionObserver' in window) {
      lista.classList.add('por-girar');
      io = new IntersectionObserver((ent) => {
        const nuevas = ent.filter((e) => e.isIntersecting).map((e) => e.target);
        nuevas.forEach((it) => io.unobserve(it));
        if (nuevas.length) ola(nuevas);
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.15 });
      items.forEach((it) => io.observe(it));
      lista.addEventListener('transitionend', (e) => {
        const it = e.target.closest && e.target.closest('.tesela');
        if (it && e.target === it && it.classList.contains('vista')) it.classList.add('girada');
      });
    }

    const filtros = $('[data-filtros]', sec), estado = $('[data-filtro-estado]', sec);
    if (!filtros) return;
    filtros.hidden = false;
    const chips = $$('[data-filtro]', filtros);
    chips.forEach((chip) => chip.addEventListener('click', () => {
      const g = chip.dataset.filtro;
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      const visibles = [];
      items.forEach((it) => {
        const ver = g === '*' || it.dataset.grupo === g;
        it.hidden = !ver;
        if (ver) visibles.push(it);
      });
      if (estado) estado.textContent = visibles.length === 1 ? 'Se ve 1 foto' : `Se ven ${visibles.length} fotos`;
      if (!io) return;
      // las que quedan vuelven a girar, en ola
      visibles.forEach((it) => { io.unobserve(it); it.classList.remove('vista', 'girada'); it.style.removeProperty('--retraso'); });
      void lista.offsetWidth;
      requestAnimationFrame(() => ola(visibles));
    }));
  });
}

agua();
fases();
galerias();
