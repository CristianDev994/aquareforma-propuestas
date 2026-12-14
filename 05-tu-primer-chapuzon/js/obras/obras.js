/* Propuesta 5 · Obras reales: lo propio de esta página. Lo común (cabecera, menú, visor de fotos y vídeos) lo
   arranca js/main.js, igual que en la portada.
   El índice de la galería:
   - marca dónde estás: la fase de la piscina, el tema de reforma o el tipo de obra que tienes delante;
   - en las fases de la piscina se llena de agua según bajas (--nivel y --nivel-tubo, de 0 a 1), hasta el primer
     chapuzón, y cada fase se marca cuando el agua llega a ella;
   - en el móvil es una barra fija bajo la cabecera que dice dónde estás y abre el índice entero.
   Sin JavaScript el índice queda como una lista normal al principio de la galería, y todo lo demás se ve igual. */
const doc = document, raiz = doc.documentElement;
const $ = (s, r = doc) => r.querySelector(s);
const $$ = (s, r = doc) => Array.from(r.querySelectorAll(s));
const sinMovimiento = () => raiz.classList.contains('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;

function indice() {
  const nav = $('[data-indice]');
  if (!nav) return;
  const lista = $('[data-indice-lista]', nav), boton = $('[data-indice-boton]', nav), donde = $('[data-indice-donde]', nav);
  const tubo = $('.indice-fases', nav);
  const ancho = matchMedia('(min-width: 1024px)');
  const marcas = $$('a[data-donde]', lista)
    .map((a) => ({ a, li: a.closest('li'), destino: doc.getElementById(a.hash.slice(1)), donde: a.dataset.donde }))
    .filter((m) => m.destino);
  const fases = marcas.filter((m) => tubo && tubo.contains(m.a));
  const textoInicial = donde ? donde.textContent : '';

  // Dónde empieza cada destino en la página y dónde cae el punto de cada fase en el tubo del índice
  let tops = [], topsFases = [], puntos = [];
  function medirTubo() {
    if (!tubo || !fases.length) return;
    const rt = tubo.getBoundingClientRect();
    if (!rt.height) return;   // el índice del móvil, cerrado: se mide al abrirlo
    puntos = fases.map((m) => { const r = m.a.getBoundingClientRect(); return r.top - rt.top + r.height / 2; });
    tubo.style.setProperty('--tubo-arriba', puntos[0].toFixed(1) + 'px');
    tubo.style.setProperty('--tubo-alto', Math.max(1, puntos[puntos.length - 1] - puntos[0]).toFixed(1) + 'px');
  }
  function medir() {
    const y = window.scrollY;
    tops = marcas.map((m) => m.destino.getBoundingClientRect().top + y);
    topsFases = fases.map((m) => m.destino.getBoundingClientRect().top + y);
    medirTubo();
    actual = -2;
    pedir();
  }

  // Que el enlace de donde estás se vea dentro de su lista, si la lista no cabe entera
  function verDentro(caja, a) {
    if (caja.scrollHeight <= caja.clientHeight + 1) return;
    const rc = caja.getBoundingClientRect(), ra = a.getBoundingClientRect();
    if (ra.top >= rc.top + 8 && ra.bottom <= rc.bottom - 8) return;
    caja.scrollTo({ top: caja.scrollTop + (ra.top - rc.top) - (rc.height - ra.height) / 2, behavior: sinMovimiento() ? 'auto' : 'smooth' });
  }

  let actual = -2, pendiente = 0;
  function pedir() { if (!pendiente) pendiente = requestAnimationFrame(actualizar); }
  function actualizar() {
    pendiente = 0;
    const linea = window.scrollY + window.innerHeight * 0.4;

    // 1. Dónde estás: el último destino que ha pasado la línea (al 40 % de la pantalla)
    let i = -1;
    for (let k = 0; k < tops.length; k++) if (tops[k] <= linea) i = k;
    if (i !== actual) {
      actual = i;
      marcas.forEach((m, k) => { if (k === i) m.a.setAttribute('aria-current', 'location'); else m.a.removeAttribute('aria-current'); });
      if (donde) donde.textContent = i >= 0 ? marcas[i].donde : textoInicial;
      if (i >= 0 && ancho.matches) verDentro(nav, marcas[i].a);
    }

    // 2. El agua: la fase en la que estás y lo que llevas de ella
    const n = topsFases.length;
    let p = 0;   // en fases: 0 = primera fase, n - 1 = el primer chapuzón
    if (n > 1 && linea >= topsFases[0]) {
      p = n - 1;
      for (let k = 0; k < n - 1; k++) {
        if (linea < topsFases[k + 1]) { p = k + (linea - topsFases[k]) / Math.max(1, topsFases[k + 1] - topsFases[k]); break; }
      }
    }
    const nivel = n > 1 ? p / (n - 1) : 0;
    nav.style.setProperty('--nivel', nivel.toFixed(4));
    if (tubo) {
      let enTubo = nivel;
      if (puntos.length === n && n > 1) {
        const k = Math.min(n - 2, Math.floor(p)), f = p - k;
        enTubo = (puntos[k] + f * (puntos[k + 1] - puntos[k]) - puntos[0]) / Math.max(1, puntos[n - 1] - puntos[0]);
      }
      tubo.style.setProperty('--nivel-tubo', Math.min(1, Math.max(0, enTubo)).toFixed(4));
      fases.forEach((m, k) => m.li.classList.toggle('pasada', linea >= topsFases[0] && k <= p + 1e-6));
    }
  }

  // En el móvil, el botón de la barra abre y cierra el índice
  if (boton) {
    nav.classList.add('con-boton');
    boton.hidden = false;
    const abierta = () => nav.classList.contains('abierta');
    const cerrar = (devolverFoco) => {
      if (!abierta()) return;
      nav.classList.remove('abierta');
      boton.setAttribute('aria-expanded', 'false');
      if (devolverFoco) boton.focus();
    };
    boton.addEventListener('click', () => {
      if (abierta()) { cerrar(false); return; }
      nav.classList.add('abierta');
      boton.setAttribute('aria-expanded', 'true');
      medirTubo();
      actual = -2;
      actualizar();
      const m = marcas[actual];
      if (m) verDentro(lista, m.a);
    });
    lista.addEventListener('click', (e) => { if (e.target.closest('a')) cerrar(false); });
    doc.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierta()) cerrar(true); });
    doc.addEventListener('click', (e) => { if (abierta() && !nav.contains(e.target)) cerrar(false); });
    const alCambiar = () => { cerrar(false); medir(); };
    if (ancho.addEventListener) ancho.addEventListener('change', alCambiar); else if (ancho.addListener) ancho.addListener(alCambiar);
  }

  window.addEventListener('scroll', pedir, { passive: true });
  let espera = 0;
  const luego = () => { clearTimeout(espera); espera = setTimeout(medir, 120); };
  window.addEventListener('resize', luego);
  window.addEventListener('load', medir);
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(medir);
  // Las fotos guardan su sitio desde el principio (aspect-ratio), pero los textos cambian al llegar las letras
  if ('ResizeObserver' in window) new ResizeObserver(luego).observe($('.galeria-cuerpo') || doc.body);
  medir();
}

indice();
