/* =============================================================================
   main.js — Aquareforma · Propuesta 1 «Bajo el agua»
   Une el agua (agua.js) con la página: precios, orillas (la línea de flotación),
   profundímetro, menú móvil, comparador antes/después, visor de fotos y formularios.
   Script clásico: funciona con doble clic (file://) y desde un servidor.
   ============================================================================= */
(function () {
  'use strict';

  /* ---------- Datos de contacto (cambiar aquí si cambian) ---------- */
  const CONTACTO = {
    telefono: '+34698930488',
    telefonoVisible: '698 930 488',   // espacios de no separación: el número no se parte
    whatsapp: '34698930488',
    email: 'dwvg2025@hotmail.com'
  };

  // PRECIOS ORIENTATIVOS PROVISIONALES — Diego debe confirmarlos antes de publicar. IVA no incluido.
  const PRECIOS = {
    calidad: { basica: 0.85, media: 1, alta: 1.35 },           // multiplicador para reformas
    bano:        { nombre: 'Reforma de baño completo', base: [2500, 3500], porM2: [450, 1100], plazo: '1–2 semanas' },
    ducha:       { nombre: 'Cambio de bañera por plato de ducha', fijo: [1200, 2500] },
    cocina:      { nombre: 'Reforma de cocina', base: [3000, 5000], porM2: [400, 1250] },
    integral:    { nombre: 'Reforma integral de vivienda', porM2: [450, 850] },
    pintura:     { nombre: 'Pintura interior (m² de pared y techo)', porM2: [8, 14] },
    pladur:      { nombre: 'Tabique o trasdosado de pladur', porM2: [35, 60] },
    techo:       { nombre: 'Falso techo de pladur', porM2: [30, 50] },
    porcelanico: { nombre: 'Solado porcelánico (material medio y colocación)', porM2: [40, 75] },
    tarima:      { nombre: 'Tarima o parquet instalado', porM2: [30, 70] },
    impermeab:   { nombre: 'Impermeabilización de terraza o cubierta', porM2: [35, 70] },
    cesped:      { nombre: 'Césped artificial instalado', porM2: [25, 45] },
    clima:       { nombre: 'Aire acondicionado split instalado', fijo: [900, 1800] },
    gresite:     { nombre: 'Renovación de gresite de piscina', porM2: [60, 110] },
    fugas:       { nombre: 'Detección y reparación de fugas en piscina', desde: 250 },
    puestaPunto: { nombre: 'Puesta a punto de piscina (visita)', desde: 80 },
    piscina: {
      nombre: 'Piscina de hormigón proyectado',
      porM2Lamina: [780, 1250],                  // € por m² de lámina de agua (8 × 4 m ≈ 25.000–40.000 €)
      factorTipo: { clasica: 1, desbordante: 1.55 },
      extras: { cascada: [2500, 6000], playa: [3000, 8000], led: [600, 1500], escalera: [800, 1800], bombaCalor: [3000, 6000] },
      profundidadMas16: 0.08,                    // +8 % si la profundidad máxima supera 1,6 m
      plazo: 'unas 6 semanas, según tamaño y complejidad'
    },
    // Rangos de referencia para mostrar sin simulador (baño y cocina dependen de los m²)
    referencia: { bano: [4500, 9000], cocina: [6000, 15000] }
  };
  // Cálculo: piscina = largo × ancho × porM2Lamina × factorTipo (× 1.08 si prof. > 1,6 m). Redondeo a centenas.

  const Agua = window.Agua || { ok: false };
  const raiz = document.documentElement;
  const NBSP = ' ';
  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
  const alCambiar = (mq, fn) => (mq.addEventListener ? mq.addEventListener('change', fn) : mq.addListener(fn));

  const reducido = matchMedia('(prefers-reduced-motion: reduce)');
  // La misma condición que pone el filtro en el CSS: ratón y pantalla densa
  const conRefraccion = matchMedia('(hover: hover) and (pointer: fine) and (min-resolution: 1.5dppx)');

  /* =========================================================================
     1. Precios (rellenan los [data-precio] del HTML)
     ========================================================================= */
  const numero = (function () {
    try {
      const f = new Intl.NumberFormat('es-ES', { useGrouping: 'always', maximumFractionDigits: 0 });
      if (f.format(5800) === '5.800') return (n) => f.format(n);
    } catch (e) { /* motor antiguo: usamos la alternativa */ }
    return (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  })();
  const centenas = (n) => Math.round(n / 100) * 100;

  function precio(clave) {
    const p = clave.split(':');
    let par = null;
    let m2 = false;
    switch (p[0]) {
      case 'ref': par = PRECIOS.referencia[p[1]]; break;
      case 'fijo': par = PRECIOS[p[1]] && PRECIOS[p[1]].fijo; break;
      case 'm2': par = PRECIOS[p[1]] && PRECIOS[p[1]].porM2; m2 = true; break;
      case 'extra': par = PRECIOS.piscina.extras[p[1]]; break;
      case 'desde': {
        const d = PRECIOS[p[1]] && PRECIOS[p[1]].desde;
        if (d == null) return null;
        return { ver: 'Desde ' + numero(d) + NBSP + '€', oir: 'desde ' + numero(d) + ' euros' };
      }
      case 'recargo': {
        const pc = Math.round(PRECIOS.piscina.profundidadMas16 * 100);
        return { ver: '+' + pc + NBSP + '%', oir: 'un ' + pc + ' % más' };
      }
      case 'piscina': {
        const sup = Number(p[1]) * Number(p[2]);
        const f = PRECIOS.piscina.factorTipo[p[3]] || 1;
        const l = PRECIOS.piscina.porM2Lamina;
        par = [centenas(sup * l[0] * f), centenas(sup * l[1] * f)];
        break;
      }
    }
    if (!par) return null;
    const a = numero(par[0]);
    const b = numero(par[1]);
    return m2
      ? { ver: a + '–' + b + NBSP + '€/m²', oir: 'de ' + a + ' a ' + b + ' euros por metro cuadrado' }
      : { ver: a + '–' + b + NBSP + '€', oir: 'de ' + a + ' a ' + b + ' euros' };
  }

  $$('[data-precio]').forEach((el) => {
    const t = precio(el.getAttribute('data-precio'));
    if (!t) return;
    const ver = document.createElement('span');
    ver.setAttribute('aria-hidden', 'true');
    ver.textContent = t.ver;
    const oir = document.createElement('span');
    oir.className = 'solo-lector';
    oir.textContent = t.oir;
    el.replaceChildren(ver, oir);
  });

  /* Enlaces de WhatsApp: en otra pestaña (en el móvil abren la app) */
  $$('a[data-wa]').forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });

  /* =========================================================================
     2. Menú móvil (diálogo a pantalla completa)
     ========================================================================= */
  const botonMenu = $('.boton-menu');
  const menuMovil = $('#menu-movil');
  const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

  function teclaMenu(e) {
    if (e.key === 'Escape') { e.preventDefault(); cerrarMenu(true); return; }
    if (e.key !== 'Tab') return;
    const f = $$(ENFOCABLES, menuMovil).filter((el) => el.getClientRects().length);
    if (!f.length) return;
    const primero = f[0];
    const ultimo = f[f.length - 1];
    if (!menuMovil.contains(document.activeElement)) { e.preventDefault(); primero.focus(); }
    else if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
  }
  function abrirMenu() {
    menuMovil.hidden = false;
    botonMenu.setAttribute('aria-expanded', 'true');
    raiz.classList.add('menu-abierto');
    document.addEventListener('keydown', teclaMenu);
    const cerrar = $('.menu-movil__cerrar', menuMovil);
    if (cerrar) cerrar.focus();
  }
  function cerrarMenu(devolverFoco) {
    if (!menuMovil || menuMovil.hidden) return;
    menuMovil.hidden = true;
    botonMenu.setAttribute('aria-expanded', 'false');
    raiz.classList.remove('menu-abierto');
    document.removeEventListener('keydown', teclaMenu);
    if (devolverFoco) botonMenu.focus();
  }
  if (botonMenu && menuMovil) {
    botonMenu.addEventListener('click', () => (menuMovil.hidden ? abrirMenu() : cerrarMenu(true)));
    const cerrar = $('.menu-movil__cerrar', menuMovil);
    if (cerrar) cerrar.addEventListener('click', () => cerrarMenu(true));
    // Al elegir una sección se cierra y el navegador baja hasta ella
    menuMovil.addEventListener('click', (e) => { if (e.target.closest('a')) cerrarMenu(false); });
    alCambiar(matchMedia('(min-width: 1024px)'), (m) => { if (m.matches) cerrarMenu(false); });
  }

  /* =========================================================================
     3. Medidas de la página (se recalculan al cambiar de tamaño)
     ========================================================================= */
  const secciones = $$('main > section[id]').map((el) => ({
    el,
    id: el.id,
    prof: parseFloat(el.getAttribute('data-prof')) || 0,
    seco: el.classList.contains('seco'),
    top: 0,
    bottom: 0
  }));
  const PROF_MAX = secciones.reduce((m, s) => Math.max(m, s.prof), 0) || 1;
  const pie = $('.pie');
  const mosaico = $('.hero__mosaico');
  const hero = $('.hero');
  const titulo = $('.hero__titulo');
  const profundimetro = $('.profundimetro');
  const marca = profundimetro && $('.profundimetro__marca', profundimetro);
  const lectura = profundimetro && $('.profundimetro__lectura', profundimetro);

  const M = { vh: window.innerHeight, pieTop: Infinity, regla: 0, heroAlto: 1, logo: null, titulo: null };

  /* ---------- Orillas: la línea de agua entre lo mojado y lo seco ---------- */
  const SVGNS = 'http://www.w3.org/2000/svg';
  const ALTO_ORILLA = 80;
  const orillas = [];
  $$('.seco[data-orillas]').forEach((sec) => {
    sec.getAttribute('data-orillas').split(/\s+/).forEach((lado) => {
      if (lado !== 'arriba' && lado !== 'abajo') return;
      const div = document.createElement('div');
      div.className = 'orilla orilla--' + lado;
      div.setAttribute('aria-hidden', 'true');
      const svg = document.createElementNS(SVGNS, 'svg');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('focusable', 'false');
      svg.setAttribute('viewBox', '0 0 1000 ' + ALTO_ORILLA);
      const caminos = {};
      ['relleno', 'mojado', 'menisco', 'brillo'].forEach((n) => {
        const pth = document.createElementNS(SVGNS, 'path');
        pth.setAttribute('class', 'orilla__' + n);
        svg.appendChild(pth);
        caminos[n] = pth;
      });
      div.appendChild(svg);
      sec.appendChild(div);
      orillas.push({
        el: div, svg, caminos,
        arriba: lado === 'arriba',
        base: lado === 'arriba' ? 46 : 34,     // altura de la línea dentro de la franja de 80 px
        semilla: 0.6 + orillas.length * 2.17,
        top: 0,
        ancho: 0
      });
    });
  });

  function scrollActual() { return window.scrollY || window.pageYOffset || 0; }

  function medir() {
    const sy = scrollActual();
    M.vh = window.innerHeight;
    secciones.forEach((s) => {
      const r = s.el.getBoundingClientRect();
      s.top = r.top + sy;
      s.bottom = r.bottom + sy;
    });
    M.pieTop = pie ? pie.getBoundingClientRect().top + sy : Infinity;
    orillas.forEach((o) => {
      const r = o.el.getBoundingClientRect();
      o.top = r.top + sy;
      const w = Math.max(1, Math.round(r.width));
      if (w !== o.ancho) {
        o.ancho = w;
        o.svg.setAttribute('viewBox', '0 0 ' + w + ' ' + ALTO_ORILLA);
      }
    });
    M.regla = profundimetro ? profundimetro.clientHeight : 0;
    M.heroAlto = hero ? Math.max(1, hero.offsetHeight) : 1;
    if (mosaico) {
      const r = mosaico.getBoundingClientRect();
      const alfa = parseFloat(getComputedStyle(mosaico).getPropertyValue('--alfa'));
      M.logo = r.height > 0
        ? { cx: r.left + r.width / 2, cy: r.top + sy + r.height / 2, alto: r.height, alfa: isNaN(alfa) ? 1 : alfa }
        : null;
    }
    if (titulo) {
      const r = titulo.getBoundingClientRect();
      M.titulo = { cx: r.left + r.width / 2, cy: r.top + sy + r.height / 2, alto: r.height };
    }
    // El mundo de la piscina para el motor 3D (agua3d.js): tramos con su profundidad y líneas de agua,
    // en px de página. El nivel 1 (agua.js) no lo usa.
    if (Agua.mundo) {
      Agua.mundo(
        secciones.map((s) => ({ id: s.id, top: s.top, bottom: s.bottom, prof: s.prof, seco: s.seco })),
        { orillas: orillas.map((o) => ({ y: o.top + o.base, arriba: o.arriba, semilla: o.semilla })), pie: M.pieTop, profMax: PROF_MAX }
      );
    }
    ponerLogo(sy);
    medirFlotantes(sy);
  }

  /* ---------- Lo que flota en el agua: su sombra en el fondo y, detrás del texto, algo más de oscuro ----------
     Solo con el motor 3D (Agua.sombras): la luz que cruza la página donde hay una foto, un panel, la
     corchera o el titular no llega al fondo; y detrás de los textos el agua se oscurece un poco (máscara de
     legibilidad). [selector, opacidad, tipo: 0 lleno, 1 corchera (flotadores de 14 px), 2 solo máscara]
     Detrás de todo lo de tipo 2 el 3D suaviza además las cáusticas (sin filamentos casi blancos bajo la letra)
     y no pinta rayos. En la portada, un solo velo: el de CSS (.hero__contenido::before, el de la v1), así que
     la máscara del titular y la entradilla no oscurece (opacidad 0). Con el agua clara de la ronda 1 de
     correcciones, detrás de cada bloque de texto el agua perdía el 70 % de su luz con un borde de ~90 px, y
     se veían cajas oscuras. Ahora es una mancha de esquinas muy redondeadas y caída larga (~190 px) que
     quita un 42 %: el contraste lo ponen sobre todo las cáusticas desenfocadas y casi planas bajo la letra
     (sin filamentos claros: el p90 del fondo queda cerca de su mediana), el agua más honda al bajar y la
     sombra del texto. De noche, sin máscara */
  const FLOTANTES = [
    ['.agua-sec .foto', 0.85, 0], ['.plan', 0.62, 0], ['.plazos', 0.62, 0], ['.agua-sec .corchera', 0.8, 1],
    ['.agua-sec .panel-claro', 0.9, 0], ['.hero__titulo', 0.25, 0],
    ['.agua-sec .cabeza-sec', 0.55, 2], ['.agua-sec .calle__texto', 0.55, 2],
    ['.agua-sec .piscinas__extras', 0.55, 2], ['.agua-sec .mantenimiento', 0.55, 2], ['.hero__pista', 0.3, 2],
    ['.agua-sec .pasos', 0.55, 2], ['.agua-sec .zonas__calle', 0.55, 2], ['.agua-sec .zonas__resto', 0.55, 2],
    ['.agua-sec .faq', 0.55, 2], ['.agua-sec .preguntas__cabeza', 0.55, 2],
    ['.agua-sec .contacto__texto', 0.55, 2], ['.agua-sec .nota-precio', 0.55, 2],
    // Los datos de la portada (texto de 15 px, abajo del velo del titular): un poco de máscara propia
    ['.hero__datos', 0.4, 2],
    ['.hero__flota', 0, 2]   // solo «aquí hay texto» (sin oscurecer: ya está el velo de CSS)
  ];
  /* Con el motor 3D, la máscara de legibilidad va por renglón (no por bloque): una textura en px de página
     (1/8, como mucho 4096 de alto) con cada renglón de texto de esos bloques (Range.getClientRects), algo
     ensanchado y difuminado. R: cuánto se oscurece el agua justo detrás (letra de menos de 24 px, un 78 %;
     la grande, un 60 %: con un 38 % se quedaba en 2,75:1 de mediana en Piscinas con movimiento reducido
     y con un 52 %, en 2:1 en el p90 el «Hormigón proyectado» sobre la luz del tramo; en la portada, que ya lleva su velo, un 68 % de eso, y la grande al 38 %: los datos de 15 px de
     abajo, con el 55 %, se quedaban en 3,6-4,5:1 en el p90 con movimiento reducido), con un difuminado que
     crece con la letra (10 px hasta la de 22 px; ~29 px en un titular de 64 px: con 16 px en la pequeña, un
     renglón suelto se quedaba en el 55 % de su sombra y el p90 de las tarjetas de Piscinas bajaba a 2,6:1); G: dónde hay
     texto, más ancho (las cáusticas y el mosaico se desenfocan y se aplanan). Así el agua solo se oscurece
     pegada a la letra, como una sombra suave, y el resto del vaso sigue con su luz; la tabla de arriba queda
     para el modo sin textura */
  const MASCARA = { escala: 1 / 8, pequena: 0.78, grande: 0.6, grandePortada: 0.38, portada: 0.68, halo: 10, texto: 44 };
  let lienzoMascara = null, lienzoRenglones = null;
  function mascaraTexto(sy) {
    if (!Agua.mascaraTexto) return;
    const W = Math.ceil(innerWidth), alto = Math.max(document.documentElement.scrollHeight, innerHeight);
    const k = Math.min(MASCARA.escala, 4096 / alto);
    const cw = Math.max(1, Math.ceil(W * k)), ch = Math.max(1, Math.ceil(alto * k));
    if (!lienzoMascara) { lienzoMascara = document.createElement('canvas'); lienzoRenglones = document.createElement('canvas'); }
    const c = lienzoMascara, a = lienzoRenglones;
    for (const l of [c, a]) if (l.width !== cw || l.height !== ch) { l.width = cw; l.height = ch; }
    const x = c.getContext('2d'), xa = a.getContext('2d');
    if (!x || !xa) return;
    // Con ctx.filter (Chrome, Firefox, Safari 18): R, cada renglón difuminado con su radio en el lienzo de la
    // máscara; G, los renglones nítidos en otro lienzo que luego se pasa difuminado: el máximo por canal. Sin
    // filter: cada renglón con la sombra de su rectángulo (shadowBlur), dibujado fuera del lienzo para que solo
    // caiga la sombra
    const conFiltro = typeof x.filter === 'string';
    for (const z of [x, xa]) {
      z.globalCompositeOperation = 'source-over'; z.shadowColor = 'transparent'; z.filter = 'none';
      z.fillStyle = '#000'; z.fillRect(0, 0, cw, ch);
      z.globalCompositeOperation = 'lighten';   // máximo por canal: R y G no se pisan
    }
    const FUERA = cw + 64;
    // Cada renglón, con su propio difuminado (radio en px de la página). Con filter: R directamente en el lienzo
    // de la máscara, difuminado renglón a renglón; G, nítido en el de renglones (luego se difumina entero)
    const pinta = (l, t, w, h, color, radio, verde) => {
      if (conFiltro) {
        const z = verde ? xa : x;
        z.filter = verde ? 'none' : `blur(${(radio * k).toFixed(2)}px)`;
        z.fillStyle = color; z.fillRect(l * k, t * k, Math.max(w * k, 1), Math.max(h * k, 1));
        return;
      }
      x.shadowColor = color; x.shadowBlur = Math.max(1, radio * k * 2); x.shadowOffsetX = FUERA; x.shadowOffsetY = 0;
      x.fillStyle = color;
      x.fillRect((l - FUERA / k) * k, t * k, Math.max(w * k, 1), Math.max(h * k, 1));
    };
    const vistos = new Set();
    FLOTANTES.forEach(([sel, , tipo]) => {
      if (tipo !== 2) return;
      const portada = sel.startsWith('.hero');
      $$(sel).forEach((el) => {
        if (vistos.has(el)) return;
        vistos.add(el);
        const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim() ? 1 : 2) });
        for (let n = tw.nextNode(); n; n = tw.nextNode()) {
          const pe = n.parentElement;
          if (!pe || pe.closest('[hidden], .solo-lector')) continue;
          // (la respuesta de una pregunta cerrada no se ve: con su renglón medido igual, detrás de la pregunta
          // siguiente salía una banda oscura del ancho de la respuesta)
          if (pe.closest('details:not([open])') && !pe.closest('summary')) continue;
          const cs = getComputedStyle(pe);
          if (cs.visibility === 'hidden' || cs.display === 'none') continue;
          const fs = parseFloat(cs.fontSize) || 16, grande = fs >= 24 || (fs >= 18.66 && (parseInt(cs.fontWeight, 10) || 400) >= 700);
          const r = portada ? MASCARA.portada * (grande ? MASCARA.grandePortada : MASCARA.pequena) : (grande ? MASCARA.grande : MASCARA.pequena);
          // El difuminado crece con la letra: con el de la pequeña (10 px) detrás de un titular de 64 px quedaba una
          // caja de bordes casi rectos; con ~0,45 de la letra es una sombra que se apaga lejos de los renglones
          const radio = Math.max(MASCARA.halo, 0.45 * fs);
          const rg = document.createRange();
          rg.selectNodeContents(n);
          for (const b of rg.getClientRects()) {
            if (b.width < 2 || b.height < 4) continue;
            // (algo más ancho que el renglón y solapado con el de al lado: un párrafo queda sin rayas)
            const l = b.left - 0.6 * fs, t = b.top + sy - 0.6 * fs, w = b.width + 1.2 * fs, h = b.height + 1.2 * fs;
            if (r > 0) pinta(l, t, w, h, `rgb(${Math.round(255 * r)},0,0)`, radio);
            pinta(l, t, w, h, 'rgb(0,255,0)', MASCARA.texto, true);
          }
        }
      });
    });
    if (conFiltro) {
      x.filter = `blur(${(MASCARA.texto * k).toFixed(2)}px)`; x.drawImage(a, 0, 0);
      x.filter = 'none';
    }
    x.globalCompositeOperation = 'source-over';
    x.shadowColor = 'transparent';
    Agua.mascaraTexto(c, k);
    Agua._mascara = { lienzo: c, k };   // (pruebas)
  }
  let flotantes = [];
  function medirFlotantes(sy) {
    flotantes = [];
    if (!Agua.sombras) return;
    FLOTANTES.forEach(([sel, opacidad, tipo]) => $$(sel).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const cs = getComputedStyle(el);
      flotantes.push({ el, opacidad, tipo, fijo: cs.position === 'sticky' || cs.position === 'fixed',
        x: r.left + r.width / 2, y: r.top + sy + r.height / 2, w: r.width / 2, h: r.height / 2,
        radio: tipo === 1 ? 0 : Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.width / 2, r.height / 2) });
    }));
    mascaraTexto(sy);
  }
  // Las de cerca de la ventana, en px de la ventana (las sombras caen unos 300 px más abajo: se miran
  // también las de un poco más arriba). Como mucho 16: primero los textos (en Piscinas hay tantas fotos
  // que llenaban la lista y la máscara de la cabecera no llegaba al 3D), después lo demás.
  function sombrasVisibles(sy) {
    const lista = [];
    for (const textos of [true, false]) {
      for (const f of flotantes) {
        if ((f.tipo === 2) !== textos) continue;
        let x = f.x, y = f.y - sy, w = f.w, h = f.h;
        if (f.fijo) {
          const r = f.el.getBoundingClientRect();
          x = r.left + r.width / 2; y = r.top + r.height / 2; w = r.width / 2; h = r.height / 2;
        }
        if (y + h < (textos ? -60 : -520) || y - h > M.vh + 60) continue;   // los textos, solo en la ventana
        lista.push([x, y, w, h, f.radio, f.opacidad, f.tipo]);
        if (lista.length >= 16) return lista;
      }
    }
    return lista;
  }

  function ponerLogo(sy) {
    if (!Agua.ok || !Agua.logo) return;
    if (!M.logo) { Agua.logo(0, 0, 0, 0); return; }
    let alfa = M.logo.alfa;
    // Sin paralaje (movimiento reducido) el fondo no se mueve: el logo se desvanece al dejar la portada
    if (reducido.matches) alfa *= limitar(1 - sy / (M.heroAlto * 0.8), 0, 1);
    Agua.logo(M.logo.cx, M.logo.cy, M.logo.alto, alfa);
  }

  /* =========================================================================
     4. Profundímetro y sección actual
     ========================================================================= */
  const enlacesPorId = {};
  $$('.menu a[href^="#"], .menu-movil__lista a[href^="#"], .profundimetro a[href^="#"]').forEach((a) => {
    const id = a.getAttribute('href').slice(1);
    (enlacesPorId[id] = enlacesPorId[id] || []).push(a);
  });

  const ui = { id: null, sobre: null, fuera: null, lectura: '', y: -1, prof: 0 };

  // La lectura de profundidad se enciende mientras bajas y se apaga al parar
  let temporizadorMarcha = 0;
  function enMarcha() {
    if (!profundimetro) return;
    profundimetro.classList.add('en-marcha');
    clearTimeout(temporizadorMarcha);
    temporizadorMarcha = setTimeout(() => profundimetro.classList.remove('en-marcha'), 1200);
  }

  function actualizarUI(sy) {
    if (!secciones.length) return;
    const sonda = sy + M.vh * 0.35;
    let i = 0;
    for (let k = 0; k < secciones.length; k++) if (secciones[k].top <= sonda) i = k;
    const s = secciones[i];
    const sig = secciones[i + 1];
    const frac = limitar((sonda - s.top) / Math.max(1, s.bottom - s.top), 0, 1);
    const prof = sig ? s.prof + (sig.prof - s.prof) * frac : s.prof;
    ui.prof = prof;

    if (s.id !== ui.id) {
      if (ui.id && enlacesPorId[ui.id]) enlacesPorId[ui.id].forEach((a) => a.removeAttribute('aria-current'));
      if (enlacesPorId[s.id]) enlacesPorId[s.id].forEach((a) => a.setAttribute('aria-current', 'true'));
      ui.id = s.id;
    }

    if (!profundimetro || !M.regla) return;
    const centro = sy + M.vh / 2;
    let sobre = centro >= M.pieTop ? 'seco' : 'agua';
    for (let k = 0; k < secciones.length; k++) {
      const z = secciones[k];
      if (centro >= z.top && centro < z.bottom) { sobre = z.seco ? 'seco' : 'agua'; break; }
    }
    if (sobre !== ui.sobre) { profundimetro.setAttribute('data-sobre', sobre); ui.sobre = sobre; }

    // Sobre el pie (claro) el profundímetro ya ha cumplido: se retira
    const fuera = M.pieTop - sy < M.vh / 2 + M.regla * 0.56;
    if (fuera !== ui.fuera) { profundimetro.classList.toggle('fuera', fuera); ui.fuera = fuera; }

    const y = Math.round((prof / PROF_MAX) * M.regla * 10) / 10;
    if (y !== ui.y && marca) { marca.style.transform = 'translateY(' + y + 'px)'; ui.y = y; }
    const txt = prof.toFixed(2).replace('.', ',') + NBSP + 'm';
    if (txt !== ui.lectura && lectura) { lectura.textContent = txt; ui.lectura = txt; }
  }

  /* =========================================================================
     5. El agua: bucle de animación
     ========================================================================= */
  const T_FIJO = 7.3;            // instante elegido para el fotograma fijo (movimiento reducido)
  const PASO = 12;               // px entre puntos de la línea de agua
  // Capturas deterministas: ?t=7.3 congela el tiempo del agua y de las orillas (?congelar, en T_FIJO).
  // ?intro=0.8 congela la entrada en ese instante (s desde que carga la página: la gota cae desde 0,05 s,
  // toca el agua a 0,47 s y el texto emerge de 0,5 a 1,5 s), con el CSS; también congela el agua.
  const busqueda = new URLSearchParams(location.search);
  const tUrl = parseFloat(busqueda.get('t'));
  const introUrl = parseFloat(busqueda.get('intro'));
  const INTRO_FIJA = Number.isFinite(introUrl) ? Math.max(0, introUrl) : null;
  const IMPACTO_S = 0.47;         // la gota toca el agua (fin de la animación «caer»: .05s + .42s)
  const LUZ_S = 1.25;             // y el sol se enciende en 1,25 s: la entrada acaba a 1,72 s
  const T_CONGELADO = Number.isFinite(tUrl) ? tUrl : (busqueda.has('congelar') || INTRO_FIJA !== null ? T_FIJO : null);
  let rafId = 0;
  let medidaPendiente = true;
  let aguaVisible = true;
  // 30 fps en reposo: si en 3 s no ha habido scroll, puntero ni toques (y la entrada ha acabado), el agua
  // sigue viva pero se pinta un fotograma cada ~33 ms (uno de cada dos a 60 Hz, a cualquier frecuencia de
  // pantalla). Los motores no miden esos fotogramas (e.reposo): no son lentos, son a propósito.
  const REPOSO_MS = 3000;
  let actividadMs = 0;          // performance.now() de lo último que movió el agua o la página
  let ultimoPintado = 0;
  let ultimoRaf = 0;
  // El periodo de la pantalla: sigue enseguida a los intervalos cortos entre cuadros y muy despacio a los largos
  // (un cuadro largo es un cuadro perdido, no una pantalla más lenta)
  let periodo = 1000 / 60;
  let cadencia = 1;             // se pinta uno de cada «cadencia» cuadros (tope de fotogramas, en cuadro())
  const actividad = () => { actividadMs = performance.now(); };
  let oleaje = 0;
  let ultimoSy = scrollActual();
  let ultimoMs = 0;
  let impactoMs = 0;
  // espera → luz → hecho (o «fija», con ?intro=)
  let intro = reducido.matches ? 'hecho' : INTRO_FIJA !== null ? 'fija' : T_CONGELADO !== null ? 'hecho' : 'espera';

  const ahora = () => (T_CONGELADO !== null ? T_CONGELADO
    : Agua.ok && Agua.ahora ? Agua.ahora() : (performance.now() / 1000) % 3600);

  // La ola de las orillas: 4 copias iguales (esta, que dibuja el SVG; el GLSL de js/agua.js; el del 3D en
  // js/agua3d/glsl.js, y js/agua3d/particulas.js). No cambiar una sin las demás.
  function ola(x, t, ol, s) {
    return 5 * Math.sin(x * 0.016535 + t * 1.1 + s)
      + 2.6 * Math.sin(x * 0.041888 - t * 1.7 + s * 2)
      + ol * Math.sin(x * 0.008976 + t * 2.2 + s * 3);
  }

  function dibujarOrilla(o, t, ol) {
    const W = o.ancho;
    if (!W) return;
    const haciaSeco = o.arriba ? 5 : -5;     // el borde mojado del azulejo, en el lado seco
    let linea = '';
    let mojada = '';
    for (let x = 0; ; x += PASO) {
      const xx = Math.min(x, W);
      const y = o.base + ola(xx, t, ol, o.semilla);
      const c = x === 0 ? 'M' : 'L';
      linea += c + xx + ' ' + y.toFixed(2);
      mojada += c + xx + ' ' + (y + haciaSeco).toFixed(2);
      if (xx >= W) break;
    }
    const cierre = o.arriba ? 'L' + W + ' ' + ALTO_ORILLA + 'L0 ' + ALTO_ORILLA + 'Z' : 'L' + W + ' 0L0 0Z';
    o.caminos.relleno.setAttribute('d', linea + cierre);
    o.caminos.mojado.setAttribute('d', mojada);
    o.caminos.menisco.setAttribute('d', linea);
    o.caminos.brillo.setAttribute('d', linea);
    o.caminos.brillo.style.strokeDashoffset = (-t * 16).toFixed(1);
  }

  // Profundidad del agua para el shader: la portada es clara; al volver al agua tras la casa,
  // ya estamos más hondo (más oscuro y con menos cáusticas): el texto se lee mejor.
  function profAgua(m) {
    const a = 0.3;
    if (m <= a) return (m / a) * 0.42;
    return limitar(0.42 + 0.58 * (m - a) / Math.max(0.01, PROF_MAX - a), 0, 1);
  }

  function luz(ms) {
    if (intro === 'hecho') return 1;
    if (intro === 'espera') return 0;
    if (intro === 'fija') {
      const k = limitar((INTRO_FIJA - IMPACTO_S) / LUZ_S, 0, 1);
      return k * k * (3 - 2 * k);
    }
    const k = limitar((ms - impactoMs) / (LUZ_S * 1000), 0, 1);
    if (k >= 1) intro = 'hecho';
    return k * k * (3 - 2 * k);
  }

  /* Refracción del titular (solo con ratón y sin movimiento reducido; el filtro lo pone el CSS) */
  const ruido = document.getElementById('refraccion-ruido');
  const mapa = document.getElementById('refraccion-mapa');
  let turnoRefraccion = 0;
  let escalaRefraccion = 3;
  function animarRefraccion(t, sy) {
    if (!ruido || !mapa || !M.titulo || !conRefraccion.matches) return;
    const yC = M.titulo.cy - sy;
    if (yC < -M.titulo.alto || yC > M.vh + M.titulo.alto) return;
    turnoRefraccion = (turnoRefraccion + 1) % 2;
    if (turnoRefraccion) return;                 // basta con medio ritmo
    const bx = 0.009 + 0.0016 * Math.sin(t * 0.43);
    const by = 0.026 + 0.004 * Math.sin(t * 0.31 + 1.3);
    ruido.setAttribute('baseFrequency', bx.toFixed(5) + ' ' + by.toFixed(5));
    const onda = Agua.ok && Agua.ondaEn ? Agua.ondaEn(M.titulo.cx, yC) : 0;
    const objetivo = 3 + Math.min(4, onda * 5);   // en reposo, un vaivén apenas visible; al pasar una onda, más
    escalaRefraccion += (objetivo - escalaRefraccion) * 0.35;
    mapa.setAttribute('scale', escalaRefraccion.toFixed(2));
  }

  function pintar(t, sy, ms, vivo, reposo) {
    if (vivo) {
      const dt = ultimoMs ? limitar((ms - ultimoMs) / 1000, 0.001, 0.1) : 0.016;
      const vel = Math.abs(sy - ultimoSy) / dt;           // px/s
      const objetivo = Math.min(11, vel * 0.006);         // al hacer scroll rápido, el agua se agita
      oleaje += (objetivo - oleaje) * (objetivo > oleaje ? 0.22 : 0.035);
    } else {
      oleaje = 0;
    }
    ultimoSy = sy;
    ultimoMs = ms;

    const lista = [];
    for (let k = 0; k < orillas.length; k++) {
      const o = orillas[k];
      const yPant = o.top - sy;
      if (yPant > M.vh + 40 || yPant + ALTO_ORILLA < -40) continue;
      dibujarOrilla(o, t, oleaje);
      if (lista.length < 4) lista.push([yPant + o.base, o.arriba ? -1 : 1, oleaje, o.semilla]);
    }

    if (Agua.ok) {
      if (reducido.matches) ponerLogo(sy);
      if (Agua.sombras) Agua.sombras(sombrasVisibles(sy));
      Agua.frame({
        t,
        scrollY: sy,
        scrollFondo: vivo ? null : 0,
        prof: profAgua(ui.prof),
        luz: vivo ? luz(ms) : 1,
        intro: vivo ? frenteIntro(sy) : null,
        orillas: lista,
        medir: vivo,
        reposo: !!reposo,
        ahoraMs: ms,
        vsync: periodo,
        cadencia
      });
    }
    if (vivo) animarRefraccion(t, sy);
  }

  function cuadro(ms) {
    rafId = 0;
    if (medidaPendiente) { medidaPendiente = false; medir(); }
    const sy = scrollActual();
    actualizarUI(sy);
    if (document.hidden) return;
    if (reducido.matches) {
      pintar(T_FIJO, sy, ms, false);            // un fotograma fijo, alineado con el scroll
      return;
    }
    if (aguaVisible) {
      // (un intervalo de menos de 3 ms no es un cuadro: el mismo instante repetido, p. ej. un requestAnimationFrame
      // emulado con temporizadores; con él, el periodo se hundía y el tope se saltaba casi todos los cuadros)
      if (ultimoRaf && ms - ultimoRaf > 3) { const d = Math.min(100, ms - ultimoRaf); periodo += (d - periodo) * (d < periodo ? 0.5 : 0.01); }
      ultimoRaf = ms;
      const reposo = intro === 'hecho' && T_CONGELADO === null && oleaje < 0.05 && ms - actividadMs > REPOSO_MS;
      // Tope de fotogramas: 30 fps en reposo y, con scroll o puntero en pantallas rápidas, uno de cada n cuadros,
      // con n el mayor que deja el intervalo en 1/60 s o menos (120 y 240 Hz: 60 fps; 144 y 165 Hz: 72 y 82 fps;
      // 75, 90 y 100 Hz: todos). El doble de fotogramas no se nota en el agua y es el doble de GPU; pero el
      // gobernador mide el intervalo entre cuadros pintados contra 1/60 s, y un tope que lo pasara (uno de cada
      // dos a 90 Hz son 45 fps) le haría recortar hasta el nivel 1 en un equipo sobrado.
      const n = Math.max(1, Math.floor(1000 / 60 / periodo + 0.1));
      cadencia = n;
      const minimo = reposo ? 1000 / 30 : n > 1 ? n * periodo : 0;
      if (minimo && ms - ultimoPintado + periodo / 2 < minimo) { pedirCuadro(); return; }
      ultimoPintado = ms;
      pintar(ahora(), sy, ms, true, reposo);
      pedirCuadro();
    } else ultimoRaf = 0;
  }
  function pedirCuadro() { if (!rafId) rafId = requestAnimationFrame(cuadro); }
  function programarMedida() { medidaPendiente = true; pedirCuadro(); }
  // El motor 3D (agua3d.js) pide una medida nueva cuando toma el relevo (mundo, logo y tamaño)
  Agua.pedirMedida = programarMedida;

  window.addEventListener('scroll', () => { enMarcha(); actividad(); pedirCuadro(); }, { passive: true });
  window.addEventListener('resize', () => { actividad(); programarMedida(); });
  window.addEventListener('load', programarMedida);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(programarMedida);
  if ('ResizeObserver' in window) new ResizeObserver(programarMedida).observe(document.body);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (Agua.reiniciarMedida) Agua.reiniciarMedida();
    ultimoMs = 0;
    pedirCuadro();
  });
  alCambiar(reducido, () => {
    if (reducido.matches) intro = 'hecho';
    programarMedida();
  });

  // Solo animamos mientras se ve algo de agua
  if ('IntersectionObserver' in window) {
    const vistas = new Set();
    const io = new IntersectionObserver((entradas) => {
      entradas.forEach((en) => (en.isIntersecting ? vistas.add(en.target) : vistas.delete(en.target)));
      const antes = aguaVisible;
      aguaVisible = vistas.size > 0;
      if (aguaVisible && !antes) {
        if (Agua.reiniciarMedida) Agua.reiniciarMedida();
        ultimoMs = 0;
      }
      pedirCuadro();
    }, { rootMargin: '160px 0px' });
    $$('.agua-sec').forEach((s) => io.observe(s));
  }

  /* ---------- La entrada: cae una gota, se enciende el sol y emerge el titular ---------- */
  // Curva de Bézier cúbica del CSS (x1, y1, x2, y2): devuelve y para un x (Newton y bisección; código propio)
  function bezier(x1, y1, x2, y2) {
    const c = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
    const dc = (a, b, t) => 3 * (1 - 3 * b + 3 * a) * t * t + 2 * (3 * b - 6 * a) * t + 3 * a;
    return (x) => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 6; i++) {
        const d = dc(x1, x2, t);
        if (Math.abs(d) < 1e-6) break;
        t -= (c(x1, x2, t) - x) / d;
      }
      if (!(t >= 0 && t <= 1) || Math.abs(c(x1, x2, t) - x) > 1e-4) {
        let a = 0, b = 1;
        for (let i = 0; i < 30; i++) { t = (a + b) / 2; if (c(x1, x2, t) < x) a = t; else b = t; }
      }
      return c(y1, y2, t);
    };
  }
  const curvaAgua = bezier(0.2, 0.7, 0.2, 1);   // --ease-agua
  const flota = $('.hero__flota');
  let animEmerger = null;
  let gotaIntro = null;                         // dónde tocó el agua la gota (px de página)
  /* El frente de la entrada sigue al círculo con el que emerge el titular (la animación «emerger» del CSS:
     una máscara radial de borde suave, de 0 a 1,8 veces --ref, desde la gota): mismo centro, mismo radio y misma curva, leídos de la propia
     animación. Así el sol sale y el logo del fondo aparece a la vez que el texto. */
  function frenteIntro(sy) {
    if (intro === 'hecho' || !flota) return null;
    if (!animEmerger) {
      animEmerger = (flota.getAnimations ? flota.getAnimations() : []).find((a) => a.animationName === 'emerger') || null;
      if (!animEmerger) return null;
    }
    const tm = animEmerger.effect && animEmerger.effect.getComputedTiming ? animEmerger.effect.getComputedTiming() : null;
    const ct = animEmerger.currentTime;
    if (!tm || ct == null || !tm.duration) return null;
    const tau = (ct - tm.delay) / tm.duration;
    if (tau >= 1) return null;
    const r = flota.getBoundingClientRect();
    const ref = Math.hypot(r.width, r.height) / Math.SQRT2;   // la caja de referencia de circle(%)
    const x = r.left + origenIntro.fx * r.width, y = r.top + origenIntro.fy * r.height;
    // El círculo del texto acaba en 180 %, que no siempre llega a las esquinas de la ventana: el frente
    // sigue abriéndose (τ²) hasta pasar la más lejana
    const lejos = Math.max(Math.hypot(x, y), Math.hypot(innerWidth - x, y), Math.hypot(x, innerHeight - y),
      Math.hypot(innerWidth - x, innerHeight - y)) + 260;
    const k = Math.max(0, lejos / (1.8 * ref) - 1), ta = Math.max(0, tau);
    const f = {
      t: ct / 1000 - IMPACTO_S,                               // s desde que la gota toca el agua
      x, y, r: 1.8 * ref * curvaAgua(ta) * (1 + k * ta * ta)
    };
    if (gotaIntro) { f.xg = gotaIntro.x; f.yg = gotaIntro.y - sy; }
    return f;
  }
  /* La gota cae en agua libre, no detrás del titular: sobre la parte alta del logo del fondo (en el escritorio, a
     la derecha; en el móvil, arriba a la derecha, junto al titular). Cae en perspectiva (la cámara mira
     desde arriba): nace más grande y desplazada hacia fuera del centro de la ventana y se encoge hacia su
     punto, con su sombra acercándose (styles.css, «caer»). El texto emerge desde ese mismo punto (--ox, --oy
     de «emerger») y la luz del 3D y del nivel 1 se abre desde él (frenteIntro) */
  const origenIntro = { fx: 0.09, fy: 0.26 };
  (function colocarGota() {
    const gota = $('.hero__gota-caida'), caja = gota && gota.offsetParent, mosaico = $('.hero__mosaico'), titulo = $('.hero__titulo');
    if (!gota || !caja || !flota || reducido.matches) return;
    const rf = flota.getBoundingClientRect(), rc = caja.getBoundingClientRect();
    if (!rf.width || !rf.height) return;
    let px, py;
    const rm = mosaico ? mosaico.getBoundingClientRect() : null;
    if (rm && rm.width && rm.top < innerHeight * 0.6) {
      px = rm.left + rm.width / 2; py = rm.top + rm.height * 0.38;
    } else {
      const rt = titulo ? titulo.getBoundingClientRect() : rf;
      px = Math.min(innerWidth - 36, rf.left + rf.width * 0.84); py = rt.top + rt.height * 0.42;
    }
    gota.style.left = (px - rc.left - gota.offsetWidth / 2).toFixed(1) + 'px';
    gota.style.top = (py - rc.top - gota.offsetHeight * 0.85).toFixed(1) + 'px';
    const k = 0.57;   // una gota a 0,8 m del agua con el ojo a 2,2 m: (h / (H − h))
    gota.style.setProperty('--gx', ((px - innerWidth / 2) * k).toFixed(1) + 'px');
    gota.style.setProperty('--gy', ((py - innerHeight / 2) * k).toFixed(1) + 'px');
    origenIntro.fx = (px - rf.left) / rf.width; origenIntro.fy = (py - rf.top) / rf.height;
    flota.style.setProperty('--ox', (origenIntro.fx * 100).toFixed(2) + '%');
    flota.style.setProperty('--oy', (origenIntro.fy * 100).toFixed(2) + '%');
    // El radio de referencia de circle(%) (el de frenteIntro), para la máscara de borde suave de «emerger»
    flota.style.setProperty('--ref', (Math.hypot(rf.width, rf.height) / Math.SQRT2).toFixed(1) + 'px');
  })();
  // Al acabar de emerger, el texto se queda sin máscara (styles.css)
  if (flota) {
    flota.addEventListener('animationend', (e) => {
      if (e.target === flota && e.animationName === 'emerger') flota.classList.add('emergido');
    });
  }
  // ?intro=: la entrada congelada en ese instante (todas las animaciones CSS, en pausa en él) y la gota, que
  // ya cayó si toca. La gota, donde acaba «caer» (se mide en ese instante y se vuelve al pedido).
  if (INTRO_FIJA !== null && !reducido.matches && document.getAnimations) {
    const gotaEl = $('.hero__gota-caida');
    const anims = document.getAnimations();
    anims.forEach((a) => { a.pause(); a.currentTime = IMPACTO_S * 1000 - 1; });
    if (gotaEl) {
      const r = gotaEl.getBoundingClientRect();
      gotaIntro = { x: r.left + r.width / 2, y: r.top + r.height * 0.85 + scrollActual() };
    }
    anims.forEach((a) => { a.currentTime = INTRO_FIJA * 1000; });
    if (gotaIntro && INTRO_FIJA >= IMPACTO_S && Agua.ok) {
      Agua.gota(gotaIntro.x, gotaIntro.y - scrollActual(), 1.5, T_CONGELADO - (INTRO_FIJA - IMPACTO_S));
    }
  }
  (function prepararIntro() {
    const gota = $('.hero__gota-caida');
    if (intro === 'fija') return;
    if (intro === 'hecho' || !gota) { intro = 'hecho'; return; }
    let hecho = false;
    const impacto = () => {
      if (hecho) return;
      hecho = true;
      const r = gota.getBoundingClientRect();
      if (Agua.ok && r.width) Agua.gota(r.left + r.width / 2, r.top + r.height * 0.85, 1.5);
      if (r.width) gotaIntro = { x: r.left + r.width / 2, y: r.top + r.height * 0.85 + scrollActual() };
      impactoMs = performance.now();
      intro = 'luz';
      pedirCuadro();
    };
    const anims = gota.getAnimations ? gota.getAnimations() : [];
    const caer = anims.find((a) => a.animationName === 'caer');
    if (caer && caer.finished) caer.finished.then(impacto, impacto);
    else gota.addEventListener('animationend', (e) => { if (e.animationName === 'caer') impacto(); });
    // Por si la animación no llega a correr
    setTimeout(impacto, 1400);
  })();

  /* ---------- Tocar el agua: ondas ---------- */
  const NO_AGUA = '.seco, .albardilla, .panel-claro, dialog, .pie, .menu-movil, .profundimetro';
  const sobreAgua = (el) => aguaVisible && el && el.closest && !el.closest(NO_AGUA);
  let ultimaGota = { x: -1e4, y: -1e4, ms: 0 };

  window.addEventListener('pointerdown', (e) => {
    if (!Agua.ok || reducido.matches || !e.isPrimary || !sobreAgua(e.target)) return;
    actividad();
    Agua.gota(e.clientX, e.clientY, e.pointerType === 'mouse' ? 1.1 : 0.95);
    ultimaGota = { x: e.clientX, y: e.clientY, ms: e.timeStamp };
    pedirCuadro();
  }, { passive: true });

  window.addEventListener('pointermove', (e) => {
    if (!Agua.ok || reducido.matches || !e.isPrimary) return;
    actividad();
    // Con el motor 3D (superficie simulada), el puntero deja una estela continua; sin él, gotas sueltas
    if (Agua.estela) {
      if (sobreAgua(e.target)) Agua.estela(e.clientX, e.clientY, e.timeStamp);
      else Agua.estela(null);
      return;
    }
    const d = Math.hypot(e.clientX - ultimaGota.x, e.clientY - ultimaGota.y);
    const dt = e.timeStamp - ultimaGota.ms;
    if (d < 38 || dt < 150 || !sobreAgua(e.target)) return;
    const vel = (d / Math.max(16, dt)) * 1000;          // px/s
    Agua.gota(e.clientX, e.clientY, Math.min(0.45, 0.12 + vel * 0.00012));
    ultimaGota = { x: e.clientX, y: e.clientY, ms: e.timeStamp };
  }, { passive: true });
  // La estela se corta al levantar el dedo o al salir el ratón de la ventana
  const cortarEstela = (e) => {
    if (!Agua.estela) return;
    if (e.type === 'pointerout' ? !e.relatedTarget : e.pointerType !== 'mouse') Agua.estela(null);
  };
  ['pointerup', 'pointercancel', 'pointerout'].forEach((tipo) => window.addEventListener(tipo, cortarEstela, { passive: true }));

  /* ---------- WhatsApp flotante: en escritorio aparece cuando los botones de la portada ya no se ven ---------- */
  const ctas = $('.hero__ctas');
  if (ctas && 'IntersectionObserver' in window) {
    new IntersectionObserver((en) => raiz.classList.toggle('ctas-fuera', !en[0].isIntersecting)).observe(ctas);
  } else {
    raiz.classList.add('ctas-fuera');
  }

  /* =========================================================================
     6. Antes y después: el nivel del agua
     ========================================================================= */
  const urlFoto = (base, w, q) => base + '?w=' + w + '&q=' + q + '&auto=format&fit=crop';
  const srcsetFoto = (base) => [[700, 78], [1200, 80], [1800, 80]].map((a) => urlFoto(base, a[0], a[1]) + ' ' + a[0] + 'w').join(', ');

  const comparador = $('[data-comparador]');
  if (comparador) {
    const marco = $('.nivel__marco', comparador);
    const gota = $('.nivel__gota', comparador);
    const imgAntes = $('.nivel__img--antes', comparador);
    const imgDespues = $('.nivel__img--despues', comparador);
    const pieTexto = $('.nivel__pie-texto', comparador);
    const panel = $('#nivel-panel', comparador);
    const pares = $$('.nivel__par', comparador);
    let nivel = 50;
    let arrastrando = false;
    let desfase = 0;
    let tipoPuntero = '';

    const textoNivel = (n) => {
      if (n <= 0) return 'Solo el antes';
      if (n >= 100) return 'Solo el después';
      if (n === 50) return 'Mitad antes, mitad después';
      return 'Después al ' + n + ' %, antes al ' + (100 - n) + ' %';
    };
    const etiquetaAntes = $('.nivel__etiqueta--antes', comparador);
    const etiquetaDespues = $('.nivel__etiqueta--despues', comparador);
    const ponerNivel = (v) => {
      nivel = limitar(v, 0, 100);
      marco.style.setProperty('--nivel', nivel.toFixed(1) + '%');
      // Las etiquetas solo se ven mientras queda a la vista la foto que nombran
      const alto = marco.clientHeight || 1;
      if (etiquetaAntes) marco.classList.toggle('sin-antes', (100 - nivel) / 100 * alto < etiquetaAntes.offsetTop + etiquetaAntes.offsetHeight + 4);
      if (etiquetaDespues) marco.classList.toggle('sin-despues', nivel / 100 * alto < etiquetaDespues.offsetHeight + 18);
      const n = Math.round(nivel);
      gota.setAttribute('aria-valuenow', String(n));
      gota.setAttribute('aria-valuetext', textoNivel(n));
    };
    const nivelEn = (y) => {
      const r = marco.getBoundingClientRect();
      return ((r.bottom - y) / r.height) * 100;
    };

    // Al elegir otra obra, el agua se vacía y vuelve a subir hasta la mitad: se ve aparecer el después.
    // Cualquier gesto del usuario (arrastrar, teclado) la detiene al momento.
    let animNivel = 0;
    let turnoLlenado = 0;
    const pararLlenado = () => { cancelAnimationFrame(animNivel); animNivel = 0; turnoLlenado += 1; };
    const llenar = (hasta, ms) => {
      pararLlenado();
      if (reducido.matches) { ponerNivel(hasta); return; }
      const desde = nivel;
      let t0 = 0;
      const paso = (now) => {
        if (!t0) t0 = now;
        const k = limitar((now - t0) / ms, 0, 1);
        ponerNivel(desde + (hasta - desde) * (1 - Math.pow(1 - k, 3)));
        animNivel = k < 1 ? requestAnimationFrame(paso) : 0;
      };
      animNivel = requestAnimationFrame(paso);
    };

    marco.addEventListener('pointerdown', (e) => {
      pararLlenado();
      tipoPuntero = e.pointerType;
      const enGota = !!e.target.closest('.nivel__gota');
      // Con el dedo fuera de la gota dejamos hacer scroll; un toque se trata en "click"
      if ((!enGota && e.pointerType !== 'mouse') || e.button > 0) return;
      arrastrando = true;
      desfase = enGota ? nivelEn(e.clientY) - nivel : 0;
      try { marco.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
      if (enGota) gota.focus({ preventScroll: true });
      else ponerNivel(nivelEn(e.clientY));
      e.preventDefault();
    });
    marco.addEventListener('pointermove', (e) => { if (arrastrando) ponerNivel(nivelEn(e.clientY) - desfase); });
    const soltar = () => { arrastrando = false; };
    marco.addEventListener('pointerup', soltar);
    marco.addEventListener('pointercancel', soltar);
    marco.addEventListener('click', (e) => {
      if (tipoPuntero === 'mouse' || e.target.closest('.nivel__gota')) return;
      ponerNivel(nivelEn(e.clientY));
    });

    gota.addEventListener('keydown', (e) => {
      const pasos = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 20, PageDown: -20 };
      let v = null;
      if (Object.prototype.hasOwnProperty.call(pasos, e.key)) v = nivel + pasos[e.key];
      else if (e.key === 'Home') v = 0;
      else if (e.key === 'End') v = 100;
      if (v === null) return;
      e.preventDefault();
      pararLlenado();
      ponerNivel(v);
    });

    const cambiarFoto = (img, base, alt) => {
      if (!img || !base) return;
      img.srcset = srcsetFoto(base);
      img.src = urlFoto(base, 1200, 80);
      img.alt = alt || '';
    };
    const lista = (img) => (img && img.decode ? img.decode().catch(() => null) : Promise.resolve());
    const elegir = (par, enfocar) => {
      const cambia = par.getAttribute('aria-selected') !== 'true';
      pares.forEach((p) => {
        const sel = p === par;
        p.setAttribute('aria-selected', sel ? 'true' : 'false');
        p.tabIndex = sel ? 0 : -1;
      });
      if (panel) panel.setAttribute('aria-labelledby', par.id);
      if (enfocar) par.focus();
      if (!cambia) return;
      cambiarFoto(imgAntes, par.getAttribute('data-antes'), par.getAttribute('data-antes-alt'));
      cambiarFoto(imgDespues, par.getAttribute('data-despues'), par.getAttribute('data-despues-alt'));
      if (pieTexto) pieTexto.textContent = par.getAttribute('data-pie') || '';
      if (reducido.matches) { pararLlenado(); ponerNivel(50); return; }
      // Agua abajo (solo el antes) y, en cuanto las dos fotos están listas, sube hasta la mitad
      pararLlenado();
      ponerNivel(0);
      const turno = turnoLlenado;
      Promise.race([
        Promise.all([lista(imgAntes), lista(imgDespues)]),
        new Promise((r) => setTimeout(r, 1500))
      ]).then(() => { if (turno === turnoLlenado) llenar(50, 950); });
    };
    pares.forEach((p, i) => {
      p.addEventListener('click', () => elegir(p, false));
      p.addEventListener('keydown', (e) => {
        let j = null;
        if (e.key === 'ArrowRight') j = (i + 1) % pares.length;
        else if (e.key === 'ArrowLeft') j = (i - 1 + pares.length) % pares.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = pares.length - 1;
        if (j === null) return;
        e.preventDefault();
        elegir(pares[j], true);
      });
    });
  }

  /* =========================================================================
     7. Visor de fotos de la galería
     ========================================================================= */
  const visor = $('#visor');
  const piezas = $$('.mosaico__item');
  if (visor && piezas.length) {
    const vImg = $('.visor__img', visor);
    const vPie = $('.visor__pie', visor);
    const vCuenta = $('.visor__cuenta', visor);
    const TAM_VISOR = '(min-width: 1204px) 1180px, calc(100vw - 24px)';   /* = ancho de .visor */
    let idx = 0;
    let abridor = null;

    const mostrar = (i) => {
      idx = (i + piezas.length) % piezas.length;
      const it = piezas[idx];
      const mini = $('img', it);
      if (mini) {
        vImg.width = Number(mini.getAttribute('width')) || 1200;
        vImg.height = Number(mini.getAttribute('height')) || 800;
      }
      // El tamaño justo para la pantalla (en móvil no hace falta la de 1800 px)
      const grande = it.getAttribute('data-grande');
      vImg.sizes = TAM_VISOR;
      vImg.srcset = srcsetFoto(grande.split('?')[0]);
      vImg.src = grande;
      vImg.alt = mini ? mini.alt : '';
      const etiqueta = document.createElement('span');
      etiqueta.className = 'etiqueta-ejemplo';
      etiqueta.textContent = 'Obra de ejemplo';
      vPie.replaceChildren(etiqueta, document.createTextNode(' ' + (it.getAttribute('data-pie') || '')));
      vCuenta.textContent = (idx + 1) + ' de ' + piezas.length;
      [idx - 1, idx + 1].forEach((k) => {          // precarga de las vecinas
        const o = piezas[(k + piezas.length) % piezas.length];
        const im = new Image();
        im.sizes = TAM_VISOR;
        im.srcset = srcsetFoto(o.getAttribute('data-grande').split('?')[0]);
        im.src = o.getAttribute('data-grande');
      });
    };

    if (typeof visor.showModal === 'function') piezas.forEach((it) => it.setAttribute('aria-haspopup', 'dialog'));
    piezas.forEach((it, i) => it.addEventListener('click', () => {
      if (typeof visor.showModal !== 'function') { window.open(it.getAttribute('data-grande'), '_blank', 'noopener'); return; }
      abridor = it;
      mostrar(i);
      visor.showModal();
      raiz.classList.add('visor-abierto');
      const sig = $('[data-visor="siguiente"]', visor);
      if (sig) sig.focus();
    }));
    visor.addEventListener('click', (e) => {
      const b = e.target.closest('[data-visor]');
      if (b) {
        const accion = b.getAttribute('data-visor');
        if (accion === 'cerrar') visor.close();
        else mostrar(idx + (accion === 'siguiente' ? 1 : -1));
        return;
      }
      if (e.target === visor) visor.close();       // clic fuera de la foto
    });
    visor.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); mostrar(idx + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); mostrar(idx - 1); }
    });
    visor.addEventListener('close', () => {
      raiz.classList.remove('visor-abierto');
      if (abridor) abridor.focus();
    });
  }

  /* =========================================================================
     8. Atajos al formulario: tocar un pueblo (Zonas) o un oficio (Trabaja con nosotros)
        lo deja elegido en su campo, y el campo se marca un momento
     ========================================================================= */
  const temporizadores = new WeakMap();
  const marcarCampo = (campo) => {
    if (!campo) return;
    campo.classList.remove('campo-elegido');
    void campo.offsetWidth;                      // reinicia el destello si se eligen dos seguidos
    campo.classList.add('campo-elegido');
    clearTimeout(temporizadores.get(campo));
    temporizadores.set(campo, setTimeout(() => campo.classList.remove('campo-elegido'), 2600));
  };

  // Zonas: el enlace lleva al formulario (no al principio de Contacto: en el móvil el formulario
  // queda muy abajo) y el campo Zona se marca cuando ya se ve.
  const selectZona = $('#c-zona');
  const campoZona = selectZona && selectZona.closest('.campo');
  let esperaZona = null;
  const marcarZona = () => marcarCampo(campoZona);
  // El destello espera a que termine el desplazamiento: así se ve, no ocurre fuera de pantalla
  const marcarAlLlegar = () => {
    if (esperaZona) esperaZona();
    let hecho = false;
    const listo = () => {
      if (hecho) return;
      hecho = true;
      window.removeEventListener('scrollend', listo);
      clearTimeout(t);
      esperaZona = null;
      marcarZona();
    };
    const t = setTimeout(listo, 'onscrollend' in window ? 1800 : 900);
    window.addEventListener('scrollend', listo);
    esperaZona = () => { hecho = true; window.removeEventListener('scrollend', listo); clearTimeout(t); };
  };
  $$('a[data-zona]').forEach((a) => a.addEventListener('click', () => {
    if (!selectZona) return;
    const z = a.getAttribute('data-zona');
    const op = Array.from(selectZona.options).find((o) => o.value === z || o.text === z);
    if (!op) return;
    selectZona.value = op.value;
    selectZona.dispatchEvent(new Event('change', { bubbles: true }));
    marcarAlLlegar();
    const estado = $('#form-contacto .formulario__estado');
    if (estado) {
      estado.classList.remove('es-error');
      estado.textContent = 'Zona elegida: ' + op.text + '. Completa el resto y envíalo.';
    }
  }));

  // Oficios: cada botón refleja el valor del campo "Oficio" (aria-pressed) y lo cambia.
  // Volver a tocar el elegido lo quita. El formulario está al lado (o justo debajo en el móvil).
  const selectOficio = $('#t-oficio');
  const chipsOficio = $$('.oficio-chip[data-oficio]');
  if (selectOficio && chipsOficio.length) {
    const campoOficio = selectOficio.closest('.campo');
    const estadoTrabaja = $('#form-trabaja .formulario__estado');
    const sincronizar = () => chipsOficio.forEach((b) => {
      b.setAttribute('aria-pressed', b.getAttribute('data-oficio') === selectOficio.value ? 'true' : 'false');
    });
    chipsOficio.forEach((b) => b.addEventListener('click', () => {
      const v = b.getAttribute('data-oficio');
      const op = Array.from(selectOficio.options).find((o) => o.value === v || o.text === v);
      if (!op) return;
      const quitar = selectOficio.value === op.value;
      selectOficio.value = quitar ? '' : op.value;
      selectOficio.dispatchEvent(new Event('change', { bubbles: true }));
      if (!quitar) marcarCampo(campoOficio);
      if (estadoTrabaja) {
        estadoTrabaja.classList.remove('es-error');
        estadoTrabaja.textContent = quitar ? 'Oficio quitado. Elige el tuyo para poder enviarlo.' : 'Oficio elegido: ' + op.text + '. Completa el resto y envíalo.';
      }
    }));
    selectOficio.addEventListener('change', sincronizar);
    // Un reset del formulario o un valor que el navegador restaura al volver no avisan con 'change'
    if (selectOficio.form) selectOficio.form.addEventListener('reset', () => setTimeout(sincronizar, 0));
    window.addEventListener('pageshow', sincronizar);
    sincronizar();
  }

  /* =========================================================================
     9. Formularios → WhatsApp o email con el mensaje ya escrito
     ========================================================================= */
  const RE_TEL = /^\+?\d{9,15}$/;

  function mensajeError(c) {
    const v = (c.value || '').trim();
    if (c.required && !v) return c.getAttribute('data-msg-vacio') || 'Rellena este campo.';
    if (!v) return '';
    const min = parseInt(c.getAttribute('minlength'), 10);
    if (min && v.length < min) return 'Escribe al menos ' + min + ' letras.';
    if (c.type === 'tel' && !RE_TEL.test(v.replace(/[\s().\-]/g, ''))) {
      return 'Revisa el teléfono: escribe de 9 a 15 cifras, con el prefijo delante si no es español.';
    }
    return '';
  }

  function ponerError(c, msg) {
    const err = document.getElementById(c.id + '-error');
    if (!err) return;
    const ids = (c.getAttribute('aria-describedby') || '').split(/\s+/).filter((x) => x && x !== err.id);
    if (msg) {
      err.textContent = msg;
      err.hidden = false;
      c.setAttribute('aria-invalid', 'true');
      ids.push(err.id);
    } else {
      err.textContent = '';
      err.hidden = true;
      c.removeAttribute('aria-invalid');
    }
    if (ids.length) c.setAttribute('aria-describedby', ids.join(' '));
    else c.removeAttribute('aria-describedby');
  }

  function abrirWhatsApp(texto) {
    const url = 'https://wa.me/' + CONTACTO.whatsapp + '?text=' + encodeURIComponent(texto);
    const w = window.open(url, '_blank');
    if (w) { try { w.opener = null; } catch (e) { /* nada */ } }
    else window.location.href = url;
    return url;
  }

  function abrirEmail(asunto, texto) {
    const url = 'mailto:' + CONTACTO.email + '?subject=' + encodeURIComponent(asunto) + '&body=' + encodeURIComponent(texto);
    const a = document.createElement('a');
    a.href = url;
    a.click();
    return url;
  }

  function prepararFormulario(form, componer, textos) {
    if (!form) return;
    const campos = $$('input[id], select[id], textarea[id]', form).filter((c) => document.getElementById(c.id + '-error'));
    const estado = $('.formulario__estado', form);
    const decir = (txt, error) => {
      if (!estado) return;
      estado.classList.toggle('es-error', !!error);
      estado.textContent = txt;
    };

    campos.forEach((c) => {
      // Al salir del campo: avisamos si hay algo que corregir (si está vacío, solo tras intentar enviar)
      c.addEventListener('blur', () => {
        if ((c.value || '').trim() || form.dataset.intentado || c.getAttribute('aria-invalid') === 'true') {
          ponerError(c, mensajeError(c));
        }
      });
      // Al corregir: el error se borra en cuanto el dato es válido
      const revisar = () => {
        if (c.getAttribute('aria-invalid') === 'true' && !mensajeError(c)) ponerError(c, '');
      };
      c.addEventListener('input', revisar);
      c.addEventListener('change', () => {
        if (c.tagName === 'SELECT' && (c.value || form.dataset.intentado)) ponerError(c, mensajeError(c));
        else revisar();
      });
    });

    const validar = () => {
      form.dataset.intentado = '1';
      let primero = null;
      let n = 0;
      campos.forEach((c) => {
        const m = mensajeError(c);
        ponerError(c, m);
        if (m) { n += 1; if (!primero) primero = c; }
      });
      if (primero) {
        decir(n === 1 ? 'Revisa el campo marcado para poder enviarlo.' : 'Revisa los ' + n + ' campos marcados para poder enviarlo.', true);
        primero.focus();
        return false;
      }
      return true;
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!validar()) return;
      const m = componer(form);
      abrirWhatsApp(m.texto);
      decir(textos.wa, false);
    });
    const botonEmail = $('[data-enviar-email]', form);
    if (botonEmail) botonEmail.addEventListener('click', () => {
      if (!validar()) return;
      const m = componer(form);
      abrirEmail(m.asunto, m.texto);
      decir(textos.email, false);
    });
  }

  const valor = (form, nombre) => {
    const el = form.elements[nombre];
    return el && 'value' in el ? String(el.value || '').trim() : '';
  };

  const PREFERENCIA = {
    'WhatsApp': 'Prefiero que me contestéis por WhatsApp.',
    'llamada': 'Prefiero que me llaméis por teléfono.',
    'email': 'Prefiero que me contestéis por email.',
    'visita a pie de obra': 'Prefiero que vengáis a ver la obra y lo hablamos allí.'
  };

  prepararFormulario($('#form-contacto'), (form) => {
    const nombre = valor(form, 'nombre');
    const trabajo = valor(form, 'trabajo');
    const zona = valor(form, 'zona');
    const tel = valor(form, 'telefono');
    const detalle = valor(form, 'mensaje');
    const marcada = $('input[name="preferencia"]:checked', form);
    const pref = marcada ? marcada.value : 'WhatsApp';
    const urgente = form.elements.urgente && form.elements.urgente.checked;
    const lineas = ['Hola, Diego. Soy ' + nombre + ' y quiero pedir presupuesto.', '', 'Trabajo: ' + trabajo, 'Zona: ' + zona];
    if (tel) lineas.push('Teléfono: ' + tel);
    if (urgente) lineas.push('Es urgente.');
    lineas.push(PREFERENCIA[pref] || 'Prefiero: ' + pref + '.');
    if (detalle) lineas.push('', detalle);
    return { asunto: 'Presupuesto: ' + trabajo + ' en ' + zona, texto: lineas.join('\n') };
  }, {
    wa: 'Se ha abierto WhatsApp con tu mensaje ya escrito: solo falta darle a enviar. Si no lo ves, llámanos al ' + CONTACTO.telefonoVisible + '.',
    email: 'Se ha abierto tu correo con el mensaje ya escrito. Si no se abre, escríbenos a ' + CONTACTO.email + '.'
  });

  prepararFormulario($('#form-trabaja'), (form) => {
    const nombre = valor(form, 'nombre');
    const oficio = valor(form, 'oficio');
    const lineas = [
      'Hola, Diego. Soy ' + nombre + ' y me gustaría trabajar con Aquareforma.', '',
      'Oficio: ' + oficio,
      'Experiencia: ' + valor(form, 'experiencia'),
      'Zona: ' + valor(form, 'zona'),
      'Teléfono: ' + valor(form, 'telefono')
    ];
    const detalle = valor(form, 'mensaje');
    if (detalle) lineas.push('', detalle);
    return { asunto: 'Trabaja con nosotros: ' + oficio + ' (' + nombre + ')', texto: lineas.join('\n') };
  }, {
    wa: 'Se ha abierto WhatsApp con tus datos: solo falta darle a enviar. Te contestamos nosotros.',
    email: 'Se ha abierto tu correo con tus datos ya escritos. Si no se abre, escríbenos a ' + CONTACTO.email + '.'
  });

  /* ---------- Arranque ---------- */
  medir();
  medidaPendiente = false;
  actualizarUI(scrollActual());
  pedirCuadro();
})();
