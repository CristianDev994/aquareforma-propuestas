/*
  Aquareforma · Propuesta 2 · "Antes y después"
  Script clásico (sin módulos ni fetch): funciona con doble clic (file://) y por servidor.
*/
(() => {
  'use strict';

  /* =========================================================================
     DATOS
     ========================================================================= */
  const WA_NUM = '34698930488';
  const EMAIL = 'dwvg2025@hotmail.com';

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
    // Rangos de referencia del brief para mostrar sin simulador (baño y cocina completos).
    referencia: { bano: [4500, 9000], cocina: [6000, 15000] }
  };
  const AVISO_PRECIOS = 'Orientativo, IVA no incluido. El precio final, gratis y por escrito tras la visita.';

  /*
    OBRAS DE EJEMPLO (fotos de Unsplash). Sustituir por las obras reales de Diego.
    - "despues": foto principal. "antes": foto del estado previo (opcional).
    - Para una pareja real hecha desde el mismo sitio, añade  alineada: true  y se verá
      con el comparador de arrastre en el visor. Sin ella, el visor usa el conmutador Antes/Después.
    - "simulado": el antes está recreado con filtros a partir de la misma foto (solo para la propuesta).
    - id: identificador de Unsplash o ruta propia; w/h: tamaño original (para la proporción).
  */
  const OBRAS = [
    // Es una reforma de baño completa (alicatado nuevo incluido): por eso lleva el plazo de baño, 1–2 semanas.
    { cat: 'banos', titulo: 'Baño reformado: de bañera a ducha', tecnico: 'Demolición de bañera y alicatado, plato extraplano a ras de suelo, mampara fija y revestimiento porcelánico efecto mármol.', plazo: '1–2 semanas',
      antes: { id: 'photo-1650315534102-3ca1e51d41c5', w: 4576, h: 2576, alt: 'Antes: baño anticuado con alicatado viejo y bañera.' },
      despues: { id: 'photo-1771929662486-f793e08f0f16', w: 6188, h: 4126, alt: 'Después: ducha de obra con mampara de vidrio y paredes efecto mármol claro.' } },
    { cat: 'piscinas', titulo: 'Piscina con cascada', tecnico: 'Lámina de agua desde un muro revestido, con su propia bomba.', fp: '50% 42%',
      despues: { id: 'photo-1603077864615-538e955d1ad1', w: 3233, h: 5748, alt: 'Cascada de pared que cae sobre el agua de una piscina.' } },
    { cat: 'cocinas', titulo: 'De cocina de madera a cocina blanca', tecnico: 'Desmontaje de muebles, fontanería y electricidad nuevas, muebles sin tiradores y encimera clara.',
      antes: { id: 'photo-1699615823047-700ca5e2bab4', w: 4608, h: 2592, alt: 'Antes: cocina antigua con muebles de madera oscura.' },
      despues: { id: 'photo-1628745277866-0c4468030a81', w: 6240, h: 4160, alt: 'Después: cocina blanca sin tiradores con encimera clara.' } },
    { cat: 'exteriores', titulo: 'Césped artificial y solado exterior', tecnico: 'Césped artificial sobre base compactada y losas de porcelánico de exterior.',
      despues: { id: 'photo-1715934750401-64a6159a9913', w: 6144, h: 4098, alt: 'Jardín con césped artificial y losas de porcelánico exterior.' } },
    { cat: 'integrales', titulo: 'Vivienda en obra, vivienda terminada', tecnico: 'Demolición con apuntalamiento, instalaciones nuevas, solado y pintura.',
      antes: { id: 'photo-1634586648651-f1fb9ec10d90', w: 4889, h: 3259, alt: 'Antes: habitación desmantelada con puntales y escombros.' },
      despues: { id: 'photo-1630699144867-37acec97df5a', w: 6720, h: 4480, alt: 'Después: estancia recién reformada, con suelo nuevo y paredes blancas.' } },
    { cat: 'piscinas', titulo: 'Playa dentro de la piscina', tecnico: 'Zona de poca profundidad con tumbonas dentro del agua.',
      despues: { id: 'photo-1766302524641-0961724b1781', w: 7952, h: 5304, alt: 'Playa de piscina con tumbonas dentro del agua.' } },
    { cat: 'albanileria', titulo: 'Pared con humedad, pared saneada', tecnico: 'Picado del revoco dañado, mortero nuevo, sellado y pintura.',
      antes: { id: 'photo-1635513262547-520ac21726ce', w: 4032, h: 2268, alt: 'Antes: pared con la pintura desconchada por la humedad.' },
      despues: { id: 'photo-1693985120993-e9b203ce7631', w: 4032, h: 3024, alt: 'Después: pared lisa pintada de blanco con rodillo.' } },
    { cat: 'piscinas', titulo: 'Puesta a punto de piscina desbordante', tecnico: 'Vaciado y limpieza del vaso, gresite y juntas revisados, depuración en marcha.', simulado: true, alineada: true,
      antes: { id: 'photo-1543489822-c49534f3271f', w: 3456, h: 1944, alt: 'Antes (recreado): la misma piscina gris, con el agua turbia y manchas de humedad.' },
      despues: { id: 'photo-1543489822-c49534f3271f', w: 3456, h: 1944, alt: 'Después: piscina desbordante con el agua turquesa y el mar al fondo.' } },
    { cat: 'banos', titulo: 'Baño completo con bañera exenta', tecnico: 'Demolición del alicatado antiguo, fontanería nueva, doble lavabo, ducha y bañera exenta.', plazo: '1–2 semanas',
      antes: { id: 'photo-1630840450974-7c7ddad8bdfe', w: 5944, h: 3955, alt: 'Antes: baño antiguo con azulejos azules.' },
      despues: { id: 'photo-1771372012124-f7696f374a5a', w: 7008, h: 4672, alt: 'Después: baño reformado con bañera exenta, doble lavabo y ducha.' } },
    { cat: 'integrales', titulo: 'Salón abierto al mar', tecnico: 'Solado porcelánico de gran formato, pintura y barandilla de vidrio.',
      despues: { id: 'photo-1779903726785-7cf25bed78f7', w: 13992, h: 9328, alt: 'Salón comedor luminoso con vistas al mar y barandilla de vidrio.' } },
    { cat: 'cocinas', titulo: 'Cocina con isla', tecnico: 'Isla con fregadero, encimera clara y puntos de luz nuevos.',
      despues: { id: 'photo-1610276173132-c47d148ab626', w: 5365, h: 3577, alt: 'Cocina blanca con isla central y fregadero.' } },
    { cat: 'albanileria', titulo: 'Muro de bloques', tecnico: 'Bloque con mortero, a plomo y a nivel, listo para enfoscar.',
      despues: { id: 'photo-1701850009190-2859ba2aeea6', w: 6000, h: 4000, alt: 'Albañil colocando bloques con paleta y mortero.' } },
    { cat: 'banos', titulo: 'Baño adaptado', tecnico: 'Asideros junto al inodoro y acceso sin escalón.',
      despues: { id: 'photo-1656646523588-e5e2575e2ec3', w: 2880, h: 1920, alt: 'Baño adaptado con barras de apoyo junto al inodoro.' } },
    { cat: 'piscinas', titulo: 'Piscina iluminada', tecnico: 'Focos LED en el vaso para bañarse de noche.',
      despues: { id: 'photo-1678889284769-b7dcbec1f082', w: 5465, h: 3643, alt: 'Piscina iluminada de noche junto a una villa de piedra.' } },
    { cat: 'integrales', titulo: 'Parquet en espiga', tecnico: 'Parquet en espiga sobre solera nivelada, rodapié y pintura.', fp: '50% 72%',
      despues: { id: 'photo-1615800002234-05c4d488696c', w: 3446, h: 5170, alt: 'Salón blanco con suelo de parquet en espiga.' } },
    { cat: 'exteriores', titulo: 'Terraza con pérgola', tecnico: 'Pérgola, solado exterior y zona de estar a la sombra.',
      despues: { id: 'photo-1766603636772-52b1273c655d', w: 3790, h: 4737, alt: 'Terraza cubierta con pérgola y zona de estar.' } },
    { cat: 'cocinas', titulo: 'Cocina en negro mate', tecnico: 'Muebles en negro mate, encimera continua y campana integrada.',
      despues: { id: 'photo-1600684388091-627109f3cd60', w: 3879, h: 5172, alt: 'Cocina moderna con muebles en negro mate.' } },
    { cat: 'albanileria', titulo: 'Corte y colocación de cerámica', tecnico: 'Corte con radial y colocación de baldosa a junta fina.', fp: '50% 35%',
      despues: { id: 'photo-1731168273756-e02cae42265b', w: 5267, h: 7900, alt: 'Operario cortando una baldosa con radial.' } },
    { cat: 'banos', titulo: 'Ducha abierta', tecnico: 'Ducha de obra con hornacina y grifería dorada.',
      despues: { id: 'photo-1609280069904-ab36feb3f20c', w: 3376, h: 6000, alt: 'Ducha abierta con grifería dorada y azulejo claro.' } },
    { cat: 'exteriores', titulo: 'Barandillas de vidrio', tecnico: 'Barandilla de vidrio en balcones, sin tapar las vistas.',
      despues: { id: 'photo-1617036958702-0cb93be0552b', w: 6000, h: 4000, alt: 'Balcones con barandilla de vidrio.' } }
  ];

  const NOMBRES_CAT = {
    todas: 'todas las obras', banos: 'baños', cocinas: 'cocinas', piscinas: 'piscinas',
    exteriores: 'exteriores', integrales: 'reformas integrales', albanileria: 'albañilería'
  };

  /* =========================================================================
     UTILIDADES
     ========================================================================= */
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const suave = (t) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const movReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (() => {
    try {
      const f = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
      if (f.format(4500) === '4.500') return (n) => f.format(n);
    } catch (e) { /* motor antiguo: usamos la versión manual */ }
    return (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  })();
  const redondear = (n) => Math.round(n / 100) * 100;
  const esUnsplash = (id) => /^photo-/.test(id) || /images\.unsplash\.com/.test(id);
  const urlImg = (id, w) => {
    if (!esUnsplash(id)) return id; // foto propia: se usa tal cual
    const base = id.indexOf('http') === 0 ? id.split('?')[0] : `https://images.unsplash.com/${id}`;
    return `${base}?w=${w}&q=${w >= 1400 ? 80 : 75}&auto=format&fit=crop`;
  };
  const srcsetImg = (id, anchos) => (esUnsplash(id) ? anchos.map((w) => `${urlImg(id, w)} ${w}w`).join(', ') : '');
  const waURL = (msg) => `https://wa.me/${WA_NUM}?text=${encodeURIComponent(msg)}`;
  const altoCabecera = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--alto-cab')) || 60;

  /* =========================================================================
     COMPARADOR antes/después — ratón, táctil y teclado (role="slider")
     ========================================================================= */
  class Comparador {
    constructor(el, opciones = {}) {
      this.el = el;
      this.tirador = $('.comparador__tirador', el);
      this.alCambiar = opciones.alCambiar || null;
      this.alInteractuar = opciones.alInteractuar || null;
      this.pos = 50;
      this.destino = 50;
      this.puntero = null;
      this.raf = 0;
      this.resolver = null;
      el.addEventListener('pointerdown', (e) => this.abajo(e));
      el.addEventListener('pointermove', (e) => this.mover(e));
      el.addEventListener('pointerup', (e) => this.arriba(e));
      el.addEventListener('pointercancel', () => this.fin());
      el.addEventListener('lostpointercapture', () => { if (this.arrastrando) this.fin(); });
      el.addEventListener('dragstart', (e) => e.preventDefault());
      if (this.tirador) this.tirador.addEventListener('keydown', (e) => this.tecla(e));
      const inicio = opciones.inicio != null ? opciones.inicio : Number(el.dataset.inicio);
      this.fijar(Number.isFinite(inicio) ? inicio : 50, 'inicio');
    }

    fijar(p, fuente) {
      p = clamp(p, 0, 100);
      const previa = this.pos;
      this.pos = p;
      this.el.style.setProperty('--pos', p.toFixed(3));
      if (this.tirador) {
        const r = Math.round(p);
        this.tirador.setAttribute('aria-valuenow', String(r));
        this.tirador.setAttribute('aria-valuetext', `Antes ${r} %, después ${100 - r} %`);
        if (fuente !== 'inicio' && fuente !== 'reposo') this.inclinar(p - previa);
      }
      this.el.classList.toggle('sin-antes', p < 13);
      this.el.classList.toggle('sin-despues', p > 87);
      if (this.alCambiar) this.alCambiar(p, fuente);
    }

    // La gota se inclina con la velocidad del gesto, como una gota de verdad, y vuelve a su sitio
    // con un pequeño rebote al soltar (CSS). Nada de esto con movimiento reducido.
    inclinar(delta) {
      if (movReducido.matches || !delta) return;
      const t = performance.now();
      const dt = this.tInc ? clamp(t - this.tInc, 8, 120) : 16;
      this.tInc = t;
      const ang = clamp((-delta / dt) * 70, -11, 11);
      this.tirador.style.setProperty('--inclina', `${ang.toFixed(2)}deg`);
      clearTimeout(this.tVuelta);
      this.tVuelta = setTimeout(() => {
        this.tirador.style.setProperty('--inclina', '0deg');
        this.tInc = 0;
      }, 110);
    }

    aPos(x) {
      const r = this.el.getBoundingClientRect();
      return ((x - r.left) / r.width) * 100;
    }

    interactuar() {
      this.parar();
      if (this.alInteractuar) this.alInteractuar();
    }

    abajo(e) {
      if (e.button !== 0 || this.puntero !== null) return;
      if (e.target.closest('a, button')) return;
      this.interactuar();
      const enTirador = !!e.target.closest('.comparador__tirador');
      this.puntero = e.pointerId;
      this.x0 = e.clientX;
      this.y0 = e.clientY;
      if (e.pointerType === 'mouse' || enTirador) {
        this.empezar(e);
        if (enTirador && this.tirador) this.tirador.focus({ preventScroll: true });
        else this.fijar(this.aPos(e.clientX), 'puntero');
      } else {
        // Táctil sobre la foto: esperamos a ver si el gesto es horizontal (arrastre) o vertical (scroll).
        this.pendiente = true;
      }
    }

    empezar(e) {
      this.arrastrando = true;
      this.pendiente = false;
      this.el.classList.add('is-arrastrando');
      try { this.el.setPointerCapture(e.pointerId); } catch (err) { /* sin captura: seguimos igual */ }
    }

    mover(e) {
      if (e.pointerId !== this.puntero) return;
      if (this.pendiente) {
        const dx = e.clientX - this.x0;
        const dy = e.clientY - this.y0;
        if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) this.empezar(e);
        else if (Math.abs(dy) > 8) { this.pendiente = false; this.puntero = null; return; }
      }
      if (this.arrastrando) this.fijar(this.aPos(e.clientX), 'puntero');
    }

    arriba(e) {
      if (e.pointerId !== this.puntero) return;
      if (this.pendiente) this.animarA(this.aPos(e.clientX), movReducido.matches ? 0 : 260, 'toque');
      this.fin();
    }

    fin() {
      this.arrastrando = false;
      this.pendiente = false;
      this.puntero = null;
      this.el.classList.remove('is-arrastrando');
    }

    tecla(e) {
      const base = this.raf ? this.destino : this.pos;
      const paso = e.shiftKey ? 10 : 2;
      let p;
      switch (e.key) {
        case 'ArrowLeft': case 'ArrowDown': p = base - paso; break;
        case 'ArrowRight': case 'ArrowUp': p = base + paso; break;
        case 'PageDown': p = base - 10; break;
        case 'PageUp': p = base + 10; break;
        case 'Home': p = 0; break;
        case 'End': p = 100; break;
        default: return;
      }
      e.preventDefault();
      this.interactuar();
      this.animarA(clamp(p, 0, 100), movReducido.matches ? 0 : 140, 'teclado');
    }

    parar() {
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
      if (this.resolver) { this.resolver(false); this.resolver = null; }
    }

    animarA(destino, dur, fuente) {
      this.parar();
      this.destino = destino;
      if (!dur) { this.fijar(destino, fuente); return Promise.resolve(true); }
      const desde = this.pos;
      const t0 = performance.now();
      return new Promise((res) => {
        this.resolver = res;
        const paso = (t) => {
          const k = clamp((t - t0) / dur, 0, 1);
          const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          this.fijar(desde + (destino - desde) * e, fuente);
          if (k < 1) this.raf = requestAnimationFrame(paso);
          else { this.raf = 0; this.resolver = null; res(true); }
        };
        this.raf = requestAnimationFrame(paso);
      });
    }
  }

  // Parejas preparadas: data-antes / data-despues mandan sobre las fotos del HTML.
  function aplicarPareja(el) {
    const antes = el.dataset.antes;
    const despues = el.dataset.despues;
    if (!antes || !despues) return;
    const anchos = el.classList.contains('comparador--hero') ? [800, 1200, 1600, 2400] : [700, 1200];
    const base = (u) => String(u || '').split('?')[0];
    const poner = (im, url) => {
      if (!im || base(im.getAttribute('src')) === base(url)) return;
      im.src = urlImg(url, 1600);
      const ss = srcsetImg(url, anchos);
      if (ss) im.srcset = ss; else im.removeAttribute('srcset');
    };
    poner($(':scope > .comparador__img', el), despues);
    const imAntes = $('.comparador__antes .comparador__img', el);
    poner(imAntes, antes);
    const simulado = el.hasAttribute('data-antes-simulado');
    if (imAntes) imAntes.classList.toggle('es-antes--simulado', simulado);
    const suciedad = $('.suciedad', el);
    if (suciedad) suciedad.hidden = !simulado;
  }

  /* =========================================================================
     TITULAR QUE SE TRANSFORMA
     Cada letra se coloca respecto a la línea del comparador: a la izquierda
     (antes) estrecha, fina y gris polvo; a la derecha (después) ancha, firme
     y azul piscina. Las posiciones se resuelven con los anchos medidos de cada
     letra, así el cambio ocurre justo donde pasa la línea.
     ========================================================================= */
  class TituloMorph {
    constructor(el) {
      this.el = el;
      this.h1 = el.closest('h1');
      this.letras = [];
      this.lineas = [];
      this.m = [];
      this.pintado = [];
      this.hx = null;
      this.fs = 100;
      this.listo = false;
      this.A = { s: 62, w: 160, c: [141, 136, 128] };   // antes: polvo
      this.D = { s: 125, w: 820, c: [10, 110, 158] };   // después: piscina
      this.partir();
    }

    partir() {
      const walker = document.createTreeWalker(this.el, NodeFilter.SHOW_TEXT);
      const nodos = [];
      while (walker.nextNode()) nodos.push(walker.currentNode);
      nodos.forEach((n) => {
        if (!n.nodeValue.trim() && n.parentNode === this.el) { n.remove(); return; }
        const frag = document.createDocumentFragment();
        for (const ch of n.nodeValue.replace(/\s+/g, ' ')) {
          const s = document.createElement('span');
          s.className = 'ml';
          s.textContent = ch;
          frag.appendChild(s);
          this.letras.push(s);
        }
        n.parentNode.replaceChild(frag, n);
      });
    }

    pintar(i, m) {
      const { A, D } = this;
      const s = this.letras[i];
      s.style.fontStretch = `${(A.s + (D.s - A.s) * m).toFixed(2)}%`;
      s.style.fontWeight = (A.w + (D.w - A.w) * m).toFixed(1);
      s.style.color = `rgb(${Math.round(A.c[0] + (D.c[0] - A.c[0]) * m)}, ${Math.round(A.c[1] + (D.c[1] - A.c[1]) * m)}, ${Math.round(A.c[2] + (D.c[2] - A.c[2]) * m)})`;
      this.pintado[i] = m;
    }

    todas(m) { for (let i = 0; i < this.letras.length; i++) this.pintar(i, m); }

    agrupar() {
      const lineas = [];
      let actual = null;
      this.letras.forEach((s, i) => {
        const r = s.getBoundingClientRect();
        if (!actual || Math.abs(r.top - actual.top) > r.height * 0.5) {
          actual = { top: r.top, left: r.left, idx: [], ancho: 0 };
          lineas.push(actual);
        }
        actual.idx.push(i);
        if (r.width > 0) actual.ancho = r.right - actual.left;
      });
      return lineas;
    }

    // Tamaño: la línea más larga, en estado "después", ocupa el ancho disponible.
    ajustar(ancho, maxAlto) {
      this.todas(1);
      const fs0 = parseFloat(getComputedStyle(this.h1).fontSize) || 100;
      const lineas = this.agrupar();
      const maxAncho = Math.max(1, ...lineas.map((l) => l.ancho));
      let fs = fs0 * (ancho / maxAncho) * 0.985;
      if (maxAlto) fs = Math.min(fs, maxAlto / (lineas.length * 0.9));
      this.fs = clamp(fs, 30, 240);
      this.h1.style.fontSize = `${this.fs.toFixed(2)}px`;
    }

    medir() {
      const anchos = (m) => { this.todas(m); return this.letras.map((s) => s.getBoundingClientRect().width); };
      this.wA = anchos(0);
      this.wM = anchos(0.5);
      this.wD = anchos(1);
      this.lineas = this.agrupar();
      this.pintado = [];
      this.listo = true;
      if (this.hx != null) this.actualizar(this.hx);
    }

    // Línea más larga en estado "antes" (para colocar la línea de reposo dentro del titular).
    lineaMasLarga() {
      if (!this.listo) return null;
      let mejor = null;
      for (const l of this.lineas) {
        const ancho = l.idx.reduce((s, i) => s + this.wA[i], 0);
        if (!mejor || ancho > mejor.ancho) mejor = { left: l.left, ancho };
      }
      return mejor;
    }

    // Ancho de la letra i en el estado m (parábola por m = 0, 0.5 y 1).
    ancho(i, m) {
      const a = this.wA[i], b = this.wM[i], c = this.wD[i];
      return a + (-3 * a + 4 * b - c) * m + (2 * a - 4 * b + 2 * c) * m * m;
    }

    actualizar(hx) {
      this.hx = hx;
      if (!this.listo) return;
      const Z = this.fs * 0.55; // anchura de la zona de transición alrededor de la línea
      for (const linea of this.lineas) {
        let x = linea.left;
        for (const i of linea.idx) {
          let m = this.m[i] != null ? this.m[i] : 0;
          for (let k = 0; k < 4; k++) m = suave(((x + this.ancho(i, m) / 2 - hx) / Z + 1) / 2);
          x += this.ancho(i, m);
          this.m[i] = m;
          if (this.pintado[i] == null || Math.abs(m - this.pintado[i]) > 0.002) this.pintar(i, m);
        }
      }
    }
  }

  /* =========================================================================
     INICIO
     ========================================================================= */
  function iniciarHero() {
    const hero = $('[data-hero]');
    if (!hero) return null;
    const comp = $('.comparador--hero', hero);
    const wrap = $('[data-hero-titulo]', hero);
    const deck = $('[data-hero-deck]', hero);
    const replanteo = $('[data-replanteo]', hero);
    const morph = new TituloMorph($('[data-morph]', hero));
    aplicarPareja(comp);

    let rc = comp.getBoundingClientRect();
    let zonaDeck = null;   // [izq, dcha] del texto que comparte banda con el titular (escritorio)
    let tPista = 0;
    const conDemo = comp.hasAttribute('data-demo') && !movReducido.matches;
    // espera → demo → reposo; "usuario" en cuanto alguien toca el comparador.
    let estado = conDemo ? 'espera' : 'reposo';
    // Posición de reposo: si data-inicio es un número se respeta; con "auto" se calcula para que
    // la línea corte el titular por un punto legible (y la foto cerca del centro en escritorio).
    const inicioFijo = Number(comp.dataset.inicio);
    let reposo = Number.isFinite(inicioFijo) ? inicioFijo : 38;

    const quitarPista = () => {
      estado = 'usuario';
      comp.classList.remove('con-pista');
      clearTimeout(tPista);
    };
    const mostrarPista = () => {
      if (estado === 'usuario') return;
      comp.classList.add('con-pista');
      tPista = setTimeout(() => comp.classList.remove('con-pista'), 9000);
    };
    const alCambiar = (p) => {
      hero.style.setProperty('--pos', p.toFixed(3));
      const hx = rc.left + (rc.width * p) / 100;
      morph.actualizar(hx);
      if (replanteo) replanteo.style.opacity = zonaDeck && hx > zonaDeck[0] && hx < zonaDeck[1] ? '0' : '1';
    };

    const comparador = new Comparador(comp, { inicio: conDemo ? 94 : reposo, alCambiar, alInteractuar: quitarPista });

    function calcularReposo() {
      if (Number.isFinite(inicioFijo)) return inicioFijo;
      const l = morph.lineaMasLarga();
      if (!l || !rc.width) return reposo;
      // 0,48 de la línea larga cae entre letras en todos los tamaños: "Tu cas|a," y "sin sor|presas."
      // (con 0,6, en móvil la línea partía la coma y solo esta se volvía azul).
      return clamp(((l.left + l.ancho * 0.48 - rc.left) / rc.width) * 100, 18, 62);
    }

    function maquetar() {
      rc = comp.getBoundingClientRect();
      const escritorio = window.innerWidth >= 1100;
      const maxAlto = escritorio ? (window.innerHeight - altoCabecera()) * 0.3 : window.innerHeight * 0.3;
      morph.ajustar(wrap.clientWidth, maxAlto);
      morph.medir();
      rc = comp.getBoundingClientRect();
      // Línea de replanteo: prolonga el corte de la foto hacia arriba. En escritorio recorre toda la
      // banda del titular (desde la cabecera); en móvil solo cruza el titular, porque debajo va la
      // frase de quién somos y dónde trabajamos.
      const rd = deck.getBoundingClientRect();
      const deckArriba = rd.height > 0 && rd.bottom <= rc.top + 1; // escritorio: deck junto al titular
      const quien = $('.hero__quien', hero);
      const quienEnMedio = !!quien && quien.offsetTop > wrap.offsetTop && quien.offsetTop < comp.offsetTop;
      const top = deckArriba ? 0 : wrap.offsetTop + 4;
      const fin = quienEnMedio ? wrap.offsetTop + wrap.offsetHeight : comp.offsetTop;
      hero.style.setProperty('--rp-top', `${top}px`);
      hero.style.setProperty('--rp-alto', `${Math.max(0, fin - top)}px`);
      // Donde el texto de apoyo comparte banda con el titular, la línea de replanteo no lo cruza.
      zonaDeck = deckArriba ? [rd.left - 20, rd.right + 20] : null;
      reposo = calcularReposo();
      if (estado === 'reposo') comparador.fijar(reposo, 'reposo');
      else alCambiar(comparador.pos);
    }

    maquetar();
    const fuente = (document.fonts && document.fonts.load)
      ? document.fonts.load('400 100px Archivo', 'Tu casa, sin sorpresas.').then(() => document.fonts.ready).catch(() => {})
      : Promise.resolve();
    fuente.then(maquetar);
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => maquetar());

    // Barrido de demostración: una sola vez, al cargar (nunca con movimiento reducido).
    const imagenes = Promise.all($$('img', comp).map((im) => (im.complete ? Promise.resolve() : new Promise((r) => {
      im.addEventListener('load', r, { once: true });
      im.addEventListener('error', r, { once: true });
    }))));
    if (conDemo) {
      Promise.race([Promise.all([imagenes, fuente]), espera(2600)])
        .then(() => espera(380))
        .then(() => {
          if (estado !== 'espera') return false;
          estado = 'demo';
          return comparador.animarA(reposo, 1800, 'demo');
        })
        .then((completo) => {
          if (!completo) return;
          estado = 'reposo';
          mostrarPista();
        });
    } else {
      mostrarPista();
    }

    return { maquetar };
  }

  /* =========================================================================
     OBRAS · galería filtrable
     ========================================================================= */
  function metaObra(o) {
    let t = 'Obra de ejemplo.';
    if (o.plazo) t += ` Plazo típico: ${o.plazo}.`;
    if (o.simulado) t += ' Antes recreado a partir de la misma foto.';
    return t;
  }

  function plantillaObra(o, i) {
    const tam = '(min-width: 1100px) 31vw, (min-width: 640px) 46vw, 92vw';
    const anchos = [480, 800, 1200, 1600];
    const imagen = (im, clase) => `<img class="obra__img${clase ? ` ${clase}` : ''}" src="${urlImg(im.id, 800)}" srcset="${srcsetImg(im.id, anchos)}" sizes="${tam}" width="${im.w}" height="${im.h}" alt="${esc(im.alt)}" loading="lazy" decoding="async">`;
    const par = !!o.antes;
    return `<li class="obra" data-cat="${o.cat}" data-i="${i}">
      <figure class="obra__fig">
        <div class="obra__marco"${o.fp ? ` style="--fp: ${o.fp}"` : ''}>
          <button type="button" class="obra__abrir" data-abrir="${i}" aria-label="Ver en grande: ${esc(o.titulo)}">
            ${imagen(o.despues)}
            ${par ? `<span class="obra__antes">${imagen(o.antes, `es-antes${o.simulado ? ' es-antes--simulado' : ''}`)}${o.simulado ? '<span class="suciedad"></span>' : ''}</span>` : ''}
          </button>
          ${par ? `<span class="obra__estado" aria-hidden="true">Antes</span>
          <div class="par" role="group" aria-label="${esc(o.titulo)}: ver antes o después">
            <button type="button" data-ver="antes" aria-pressed="false">Antes</button>
            <button type="button" data-ver="despues" aria-pressed="true">Después</button>
          </div>` : ''}
        </div>
        <figcaption class="obra__pie">
          <h3 class="obra__titulo">${esc(o.titulo)}</h3>
          <p class="obra__tecnico">${esc(o.tecnico)}</p>
          <p class="obra__meta">${metaObra(o)}</p>
        </figcaption>
      </figure>
    </li>`;
  }

  function iniciarGaleria() {
    const ul = $('[data-galeria]');
    if (!ul) return null;
    ul.innerHTML = OBRAS.map(plantillaObra).join('');
    const items = $$('.obra', ul);
    const botones = $$('[data-filtro]');
    const estado = $('[data-filtros-estado]');
    const mas = $('[data-galeria-mas]');
    const masBtn = $('[data-galeria-ver]');
    const masTexto = $('[data-galeria-mas-texto]');
    const mqMovil = window.matchMedia('(max-width: 639px)');
    let cat = 'todas';
    let completa = false; // en "Todas", primero 9 obras (6 en móvil); el resto al pulsar "Ver … más"
    const enCat = (li) => cat === 'todas' || li.dataset.cat === cat;
    // El visor recorre todas las obras del filtro activo, también las que aún no se han desplegado.
    const api = { alAbrir: null, visibles: () => items.filter(enCat).map((li) => Number(li.dataset.i)) };

    const cuenta = { todas: OBRAS.length };
    OBRAS.forEach((o) => { cuenta[o.cat] = (cuenta[o.cat] || 0) + 1; });
    $$('[data-n]').forEach((s) => { s.textContent = String(cuenta[s.dataset.n] || 0); });

    // Ritmo editorial: cada 7 obras visibles, una destacada (alternando lado), y la última
    // obra se estira si hace falta para cerrar la rejilla sin huecos (2 y 3 columnas).
    function maquetar() {
      const vis = items.filter((li) => !li.hidden);
      const N = vis.length;
      const dest = vis.map((li, n) => n % 7 === 0 && N - n - 1 >= 2);
      const fila2 = new Array(N).fill(false);
      let tramo = 0;
      for (let n = 0; n <= N; n++) {
        if (n === N || dest[n]) {
          if (tramo % 2 === 1) fila2[n - 1] = true; // tramo impar entre destacadas: la última ocupa la fila
          tramo = 0;
        } else {
          tramo += 1;
        }
      }
      const resto3 = N % 3; // las destacadas (2 × 2) no cambian el resto
      let d = 0;
      vis.forEach((li, n) => {
        const destacada = dest[n];
        const ultima = n === N - 1 && !destacada;
        li.classList.toggle('obra--destacada', destacada);
        li.classList.toggle('obra--derecha', destacada && d % 2 === 1);
        li.classList.toggle('obra--fila-2c', fila2[n]);
        li.classList.toggle('obra--doble-3c', ultima && resto3 === 2);
        li.classList.toggle('obra--fila-3c', ultima && resto3 === 1);
        if (destacada) d += 1;
        let tam;
        if (destacada) tam = '(min-width: 1100px) 64vw, 92vw';
        else {
          const w3 = ultima && resto3 === 1 ? '92vw' : ultima && resto3 === 2 ? '64vw' : '31vw';
          tam = `(min-width: 1100px) ${w3}, (min-width: 640px) ${fila2[n] ? '92vw' : '46vw'}, 92vw`;
        }
        $$('img', li).forEach((im) => { if (im.sizes !== tam) im.sizes = tam; });
      });
    }

    function aplicar() {
      const limite = cat === 'todas' && !completa ? (mqMovil.matches ? 6 : 9) : Infinity;
      let n = 0;
      let vistas = 0;
      items.forEach((li) => {
        const dentro = enCat(li);
        const ver = dentro && n < limite;
        if (dentro) n += 1;
        if (ver) vistas += 1;
        li.hidden = !ver;
      });
      const quedan = n - vistas;
      if (mas) mas.hidden = quedan <= 0;
      if (masTexto) masTexto.textContent = `Ver ${quedan} ${quedan === 1 ? 'obra' : 'obras'} más`;
      maquetar();
      return { n, vistas };
    }

    function anunciar({ n, vistas }) {
      if (!estado) return;
      if (cat !== 'todas') estado.textContent = `Mostrando ${n} ${n === 1 ? 'obra' : 'obras'} de ${NOMBRES_CAT[cat]}.`;
      else estado.textContent = vistas < n ? `Mostrando ${vistas} de ${n} obras.` : `Mostrando las ${n} obras.`;
    }

    function filtrar(c) {
      cat = c;
      botones.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filtro === c)));
      anunciar(aplicar());
    }

    botones.forEach((b) => b.addEventListener('click', () => filtrar(b.dataset.filtro)));

    if (masBtn) {
      masBtn.addEventListener('click', () => {
        const yaVistas = items.filter((li) => !li.hidden);
        completa = true;
        anunciar(aplicar());
        // Las obras nuevas entran en cascada (responde al clic) y el foco pasa a la primera,
        // para seguir con el teclado justo donde estaba el botón.
        const nuevas = items.filter((li) => !li.hidden && !yaVistas.includes(li));
        nuevas.forEach((li, k) => {
          li.style.setProperty('--k', String(Math.min(k, 8)));
          li.classList.add('obra--nueva');
          li.addEventListener('animationend', () => li.classList.remove('obra--nueva'), { once: true });
        });
        const abrir = nuevas[0] && $('[data-abrir]', nuevas[0]);
        if (abrir) {
          abrir.focus({ preventScroll: true });
          nuevas[0].scrollIntoView({ block: 'nearest' });
        }
      });
    }
    // Al cruzar el corte de móvil (girar una tableta, por ejemplo), el primer bloque se recalcula.
    mqMovil.addEventListener('change', () => { if (cat === 'todas' && !completa) aplicar(); });
    ul.addEventListener('click', (e) => {
      const ver = e.target.closest('[data-ver]');
      if (ver) {
        const li = ver.closest('.obra');
        const antes = ver.dataset.ver === 'antes';
        li.classList.toggle('ver-antes', antes);
        $$('[data-ver]', li).forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.ver === 'antes') === antes)));
        return;
      }
      const abrir = e.target.closest('[data-abrir]');
      if (abrir && api.alAbrir) api.alAbrir(Number(abrir.dataset.abrir), abrir);
    });
    aplicar();
    return api;
  }

  /* =========================================================================
     VISOR (lightbox accesible con <dialog>)
     ========================================================================= */
  function comparadorHTML(o, anchos) {
    const im = (x, clase) => `<img class="comparador__img${clase}" src="${urlImg(x.id, 1600)}" srcset="${srcsetImg(x.id, anchos)}" sizes="100vw" alt="${esc(x.alt)}" decoding="async">`;
    return `<div class="comparador" data-inicio="50">
      ${im(o.despues, '')}
      <div class="comparador__antes">${im(o.antes, ` es-antes${o.simulado ? ' es-antes--simulado' : ''}`)}${o.simulado ? '<span class="suciedad" aria-hidden="true"></span>' : ''}</div>
      <span class="comparador__etiqueta comparador__etiqueta--antes" aria-hidden="true">Antes</span>
      <span class="comparador__etiqueta comparador__etiqueta--despues" aria-hidden="true">Después</span>
      <span class="comparador__linea" aria-hidden="true"></span>
      <div class="comparador__tirador" role="slider" tabindex="0" aria-label="Comparar antes y después: ${esc(o.titulo)}" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="Antes 50 %, después 50 %">
        <svg class="tirador__gota" viewBox="-8 -8 116 142" aria-hidden="true" focusable="false">
          <path d="M50 3C41 19 6 50 6 80a44 44 0 0 0 88 0C94 50 59 19 50 3Z" fill="#fff" stroke="#fff" stroke-width="9" stroke-linejoin="round"/>
          <use href="#logo-gota" x="0" y="0" width="100" height="126"/>
        </svg>
        <span class="tirador__flecha tirador__flecha--izq" aria-hidden="true"></span>
        <span class="tirador__flecha tirador__flecha--der" aria-hidden="true"></span>
      </div>
    </div>`;
  }

  function crearVisor(galeria) {
    const dlg = $('[data-visor]');
    if (!dlg || typeof dlg.showModal !== 'function' || !galeria) return { abrir() {} };
    const escena = $('[data-visor-escena]', dlg);
    const titulo = $('[data-visor-titulo]', dlg);
    const tecnico = $('[data-visor-tecnico]', dlg);
    const meta = $('[data-visor-meta]', dlg);
    const contador = $('[data-visor-contador]', dlg);
    const conm = $('[data-visor-conmutador]', dlg);
    const anchos = [800, 1200, 1600, 2400];
    let lista = [];
    let pos = 0;
    let origen = null;

    function marcarConm(antes) {
      const marco = $('.visor__marco', escena);
      if (marco) marco.classList.toggle('ver-antes', antes);
      $$('[data-ver]', conm).forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.ver === 'antes') === antes)));
    }

    function pintar() {
      const o = OBRAS[lista[pos]];
      const ar = (o.despues.w / o.despues.h).toFixed(4);
      const im = (x, clase) => `<img class="visor__img${clase}" src="${urlImg(x.id, 1600)}" srcset="${srcsetImg(x.id, anchos)}" sizes="100vw" alt="${esc(x.alt)}" decoding="async">`;
      if (o.antes && o.alineada) {
        escena.innerHTML = `<div class="visor__marco" style="--ar: ${ar}">${comparadorHTML(o, anchos)}</div>`;
        new Comparador($('.comparador', escena), { inicio: 50 });
        conm.hidden = true;
      } else if (o.antes) {
        escena.innerHTML = `<div class="visor__marco" style="--ar: ${ar}">${im(o.despues, '')}<div class="visor__antes">${im(o.antes, ' es-antes')}</div></div>`;
        conm.hidden = false;
        marcarConm(false);
      } else {
        escena.innerHTML = `<div class="visor__marco" style="--ar: ${ar}">${im(o.despues, '')}</div>`;
        conm.hidden = true;
      }
      titulo.textContent = o.titulo;
      tecnico.textContent = o.tecnico;
      meta.textContent = metaObra(o);
      contador.textContent = `Obra ${pos + 1} de ${lista.length}`;
    }

    function abrir(i, desde) {
      lista = galeria.visibles();
      if (!lista.length) return;
      pos = Math.max(0, lista.indexOf(i));
      origen = desde || document.activeElement;
      pintar();
      dlg.showModal();
      document.documentElement.classList.add('sin-scroll');
      $('[data-visor-cerrar]', dlg).focus();
    }
    const ir = (d) => { pos = (pos + d + lista.length) % lista.length; pintar(); };

    // Limpieza al cerrar (botón, Esc o clic fuera). Idempotente: el evento "close" llega en otra
    // tarea y, si el visor ya se ha vuelto a abrir, no debe vaciarlo.
    function limpiar() {
      if (dlg.open) return;
      document.documentElement.classList.remove('sin-scroll');
      escena.innerHTML = '';
      if (origen && document.contains(origen)) origen.focus({ preventScroll: true });
      origen = null;
    }
    function cerrar() {
      if (dlg.open) dlg.close();
      limpiar();
    }

    $('[data-visor-prev]', dlg).addEventListener('click', () => ir(-1));
    $('[data-visor-next]', dlg).addEventListener('click', () => ir(1));
    $('[data-visor-cerrar]', dlg).addEventListener('click', cerrar);
    // Clic en el fondo oscuro (fuera de la foto y de los controles): cerrar.
    // Solo si el gesto empezó también en el fondo (un arrastre del comparador no cierra).
    let desdeFondo = false;
    const esFondo = (t) => t === dlg || t === escena;
    dlg.addEventListener('pointerdown', (e) => { desdeFondo = esFondo(e.target); });
    dlg.addEventListener('click', (e) => {
      if (desdeFondo && esFondo(e.target)) cerrar();
      desdeFondo = false;
    });
    conm.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ver]');
      if (b) marcarConm(b.dataset.ver === 'antes');
    });
    dlg.addEventListener('keydown', (e) => {
      if (e.target.closest('[role="slider"]')) return; // las flechas mueven el comparador
      if (e.key === 'ArrowLeft') { e.preventDefault(); ir(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); ir(1); }
    });
    dlg.addEventListener('close', limpiar);
    return { abrir };
  }

  /* =========================================================================
     UNA OBRA, PASO A PASO (fijada en escritorio; apilada en móvil y con movimiento reducido)
     ========================================================================= */
  function iniciarPasos() {
    const sec = $('[data-pasos]');
    if (!sec) return null;
    const pista = $('[data-pasos-pista]', sec);
    const fijo = $('.pasos__fijo', sec);
    const fases = $$('.fase', sec);
    const barrido = $('[data-pasos-barrido]', sec);
    const etiquetas = $$('[data-plazo-fase]', sec);
    const mq = window.matchMedia('(min-width: 1024px) and (min-height: 620px)');
    let activo = false;
    let activaPrev = -1;
    let geo = { x: 0, w: 0 };
    let cab = 60;

    function medir() {
      cab = altoCabecera();
      if (!activo) return;
      const rf = $('.fase__foto', fases[0]).getBoundingClientRect();
      const rj = fijo.getBoundingClientRect();
      sec.style.setProperty('--bt', `${(rf.top - rj.top).toFixed(1)}px`);
      sec.style.setProperty('--ba', `${rf.height.toFixed(1)}px`);
      geo = { x: rf.left - rj.left, w: rf.width };
    }

    function actualizar() {
      if (!activo) return;
      const r = pista.getBoundingClientRect();
      const recorrido = Math.max(1, r.height - fijo.offsetHeight);
      const p = clamp((cab - r.top) / recorrido, 0, 1);
      const seg = p * (fases.length - 1);
      let activa = 0;
      let x = null;
      for (let k = 1; k < fases.length; k++) {
        const f = suave((seg - (k - 1) - 0.2) / 0.6);
        fases[k].style.setProperty('--corte', `${((1 - f) * 100).toFixed(2)}%`);
        if (f >= 0.5) activa = k;
        if (f > 0.002 && f < 0.998) x = 1 - f;
      }
      if (activa !== activaPrev) {
        fases.forEach((fa, k) => {
          fa.classList.toggle('is-activa', k === activa);
          fa.classList.toggle('is-pasada', k < activa);
        });
        etiquetas.forEach((et, k) => et.classList.toggle('is-activa', k === activa));
        activaPrev = activa;
      }
      sec.style.setProperty('--p', p.toFixed(4));
      if (x !== null) {
        sec.style.setProperty('--bx', `${(geo.x + geo.w * x).toFixed(1)}px`);
        barrido.classList.add('is-visible');
      } else {
        barrido.classList.remove('is-visible');
      }
    }

    function evaluar() {
      const debe = mq.matches && !movReducido.matches;
      if (debe !== activo) {
        activo = debe;
        activaPrev = -1;
        sec.classList.toggle('pasos--fijado', activo);
        if (!activo) {
          fases.forEach((f) => { f.classList.remove('is-activa', 'is-pasada'); f.style.removeProperty('--corte'); });
          barrido.classList.remove('is-visible');
        }
      }
      medir();
      actualizar();
    }

    mq.addEventListener('change', evaluar);
    movReducido.addEventListener('change', evaluar);
    evaluar();
    return { actualizar, medir: evaluar };
  }

  /* =========================================================================
     SERVICIOS · foto fija que cambia con el servicio activo (escritorio)
     ========================================================================= */
  function iniciarServicios() {
    const sec = $('[data-servicios]');
    if (!sec) return null;
    const items = $$('.servicio', sec);
    const fotos = $$('[data-sv]', sec);
    const pie = $('[data-servicios-pie]', sec);
    const mq = window.matchMedia('(min-width: 1024px)');
    let actual = 0;

    function activar(i) {
      if (i === actual) return;
      actual = i;
      items.forEach((li, k) => li.classList.toggle('is-activo', k === i));
      fotos.forEach((f, k) => f.classList.toggle('is-activo', k === i));
      if (pie) pie.textContent = $('.servicio__nombre', items[i]).textContent;
    }
    items.forEach((li, k) => {
      li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') activar(k); });
      li.addEventListener('focusin', () => activar(k));
    });

    function actualizar() {
      if (!mq.matches) return;
      const rs = sec.getBoundingClientRect();
      if (rs.bottom < 0 || rs.top > window.innerHeight) return;
      const ref = window.innerHeight * 0.42;
      let mejor = actual;
      let dist = Infinity;
      items.forEach((li, k) => {
        const r = li.getBoundingClientRect();
        const d = Math.abs(r.top + r.height / 2 - ref);
        if (d < dist) { dist = d; mejor = k; }
      });
      activar(mejor);
    }
    return { actualizar };
  }

  /* =========================================================================
     MÉTODO · los números pasan de "antes" a "después" al recorrerlos
     ========================================================================= */
  function iniciarMetodo() {
    const pasos = $$('.paso');
    if (!pasos.length) return null;
    const actualizar = () => {
      if (movReducido.matches) { pasos.forEach((p) => p.classList.add('is-hecho')); return; }
      const lim = window.innerHeight * 0.64;
      pasos.forEach((p) => p.classList.toggle('is-hecho', p.getBoundingClientRect().top < lim));
    };
    movReducido.addEventListener('change', actualizar);
    actualizar();
    return { actualizar };
  }

  /* =========================================================================
     CABECERA, MENÚ MÓVIL Y SECCIÓN ACTIVA
     ========================================================================= */
  function iniciarCabecera() {
    const cab = $('[data-cabecera]');
    const menu = $('[data-menu]');
    const abrirBtn = $('[data-menu-abrir]');
    const cerrarBtn = $('[data-menu-cerrar]');

    function teclas(e) {
      if (e.key === 'Escape') { e.preventDefault(); cerrar(true); return; }
      if (e.key !== 'Tab') return;
      const foco = $$('a[href], button:not([disabled])', menu).filter((el) => el.offsetParent !== null);
      if (!foco.length) return;
      const pri = foco[0];
      const ult = foco[foco.length - 1];
      if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
      else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
    }
    function abrir() {
      menu.hidden = false;
      abrirBtn.setAttribute('aria-expanded', 'true');
      document.documentElement.classList.add('sin-scroll');
      document.addEventListener('keydown', teclas);
      cerrarBtn.focus();
    }
    function cerrar(devolverFoco) {
      if (menu.hidden) return;
      menu.hidden = true;
      abrirBtn.setAttribute('aria-expanded', 'false');
      document.documentElement.classList.remove('sin-scroll');
      document.removeEventListener('keydown', teclas);
      if (devolverFoco) abrirBtn.focus();
    }
    if (menu && abrirBtn && cerrarBtn) {
      abrirBtn.addEventListener('click', abrir);
      cerrarBtn.addEventListener('click', () => cerrar(true));
      menu.addEventListener('click', (e) => { if (e.target.closest('a')) cerrar(false); });
      window.matchMedia('(min-width: 1180px)').addEventListener('change', (e) => { if (e.matches) cerrar(false); });
    }

    // Enlace de la sección visible
    const enlaces = $$('.nav a[href^="#"]');
    const secciones = enlaces.map((a) => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
    const visibles = new Set();
    if ('IntersectionObserver' in window && secciones.length) {
      const io = new IntersectionObserver((entradas) => {
        entradas.forEach((en) => { if (en.isIntersecting) visibles.add(en.target.id); else visibles.delete(en.target.id); });
        const actual = secciones.find((s) => visibles.has(s.id));
        enlaces.forEach((a) => {
          if (actual && a.getAttribute('href') === `#${actual.id}`) a.setAttribute('aria-current', 'location');
          else a.removeAttribute('aria-current');
        });
      }, { rootMargin: '-40% 0px -55% 0px' });
      secciones.forEach((s) => io.observe(s));
    }

    return { actualizar: () => cab && cab.classList.toggle('is-scroll', window.scrollY > 8) };
  }

  /* =========================================================================
     PRECIOS ORIENTATIVOS (siempre desde el objeto PRECIOS)
     ========================================================================= */
  function pintarPrecios() {
    const rango = ([a, b], u = '€') => `${fmt(a)}–${fmt(b)} ${u}`;
    const desde = (n) => `desde ${fmt(n)} €`;
    const pis = PRECIOS.piscina;
    const lamina = (l, a, tipo) => pis.porM2Lamina.map((v) => redondear(l * a * v * pis.factorTipo[tipo]));
    const filas = {
      reformas: [
        [PRECIOS.bano.nombre, rango(PRECIOS.referencia.bano)],
        [PRECIOS.ducha.nombre, rango(PRECIOS.ducha.fijo)],
        [PRECIOS.cocina.nombre, rango(PRECIOS.referencia.cocina)],
        [PRECIOS.integral.nombre, rango(PRECIOS.integral.porM2, '€/m²')],
        [PRECIOS.pintura.nombre, rango(PRECIOS.pintura.porM2, '€/m²')],
        [PRECIOS.pladur.nombre, rango(PRECIOS.pladur.porM2, '€/m²')],
        [PRECIOS.techo.nombre, rango(PRECIOS.techo.porM2, '€/m²')],
        [PRECIOS.porcelanico.nombre, rango(PRECIOS.porcelanico.porM2, '€/m²')],
        [PRECIOS.tarima.nombre, rango(PRECIOS.tarima.porM2, '€/m²')],
        [PRECIOS.impermeab.nombre, rango(PRECIOS.impermeab.porM2, '€/m²')],
        [PRECIOS.cesped.nombre, rango(PRECIOS.cesped.porM2, '€/m²')],
        [PRECIOS.clima.nombre, rango(PRECIOS.clima.fijo)]
      ],
      piscinas: [
        // "8 × 4 m" no se parte entre líneas
        [`${pis.nombre} de 8 × 4 m`, rango(lamina(8, 4, 'clasica'))],
        ['Piscina desbordante de 8 × 4 m', rango(lamina(8, 4, 'desbordante'))],
        ['Cascada (extra)', rango(pis.extras.cascada)],
        ['Playa o solárium (extra)', rango(pis.extras.playa)],
        ['Iluminación LED (extra)', rango(pis.extras.led)],
        ['Escalera (extra)', rango(pis.extras.escalera)],
        ['Bomba de calor (extra)', rango(pis.extras.bombaCalor)],
        [PRECIOS.gresite.nombre, rango(PRECIOS.gresite.porM2, '€/m²')],
        [PRECIOS.fugas.nombre, desde(PRECIOS.fugas.desde)],
        [PRECIOS.puestaPunto.nombre, desde(PRECIOS.puestaPunto.desde)]
      ]
    };
    $$('[data-precios]').forEach((tb) => {
      const f = filas[tb.dataset.precios] || [];
      tb.innerHTML = f.map(([n, r]) => `<tr><td>${esc(n)}</td><td>${r}</td></tr>`).join('');
    });
    $$('[data-precios-aviso]').forEach((p) => { p.textContent = AVISO_PRECIOS; });
  }

  /* =========================================================================
     FORMULARIOS → WhatsApp prellenado o email (sin backend)
     ========================================================================= */
  const MENSAJES = {
    nombre: 'Escribe tu nombre para saber con quién hablamos.',
    telefono: 'Revisa el teléfono: 9 cifras, o + y el prefijo si es extranjero.',
    zonaLista: 'Elige tu zona. Si no aparece, elige «Otra zona de la provincia de Málaga».',
    zonaTexto: 'Escribe el pueblo o la zona donde vives.',
    obra: 'Elige el tipo de obra. Si no aparece, elige «Otro trabajo».',
    oficio: 'Elige tu oficio.',
    experiencia: 'Elige cuánta experiencia tienes.',
    emailFalta: 'Para contestarte por email, escribe tu dirección.',
    emailMal: 'Revisa el email: debe tener la forma nombre@correo.es.'
  };
  const telefonoValido = (v) => {
    const d = v.replace(/[\s.\-()]/g, '');
    return /^\+\d{8,15}$/.test(d) || /^(0034|34)?[6789]\d{8}$/.test(d);
  };

  function validarCampo(c, form) {
    const v = (c.value || '').trim();
    switch (c.name) {
      case 'nombre': return v.length >= 2 ? '' : MENSAJES.nombre;
      case 'telefono': return telefonoValido(v) ? '' : MENSAJES.telefono;
      case 'zona': return v ? '' : (c.tagName === 'SELECT' ? MENSAJES.zonaLista : MENSAJES.zonaTexto);
      case 'obra': return v ? '' : MENSAJES.obra;
      case 'oficio': return v ? '' : MENSAJES.oficio;
      case 'experiencia': return v ? '' : MENSAJES.experiencia;
      case 'email': {
        const pref = $('[name="preferencia"]:checked', form);
        if (!v) return pref && pref.value === 'Email' ? MENSAJES.emailFalta : '';
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : MENSAJES.emailMal;
      }
      default: return '';
    }
  }

  function marcarError(c, msg) {
    const err = document.getElementById(`${c.id}-error`);
    if (err) err.textContent = msg;
    if (msg) c.setAttribute('aria-invalid', 'true');
    else c.removeAttribute('aria-invalid');
  }

  function componerMensaje(tipo, form) {
    const v = (n) => { const el = form.elements[n]; return el && 'value' in el ? String(el.value || '').trim() : ''; };
    const l = [];
    if (tipo === 'trabaja') {
      l.push('Hola, Diego. Quiero trabajar con Aquareforma.', '');
      l.push(`Nombre: ${v('nombre')}`, `Oficio: ${v('oficio')}`, `Experiencia: ${v('experiencia')}`, `Zona: ${v('zona')}`, `Teléfono: ${v('telefono')}`);
    } else {
      l.push('Hola, Diego. Os escribo desde la web de Aquareforma para pedir presupuesto.', '');
      l.push(`Nombre: ${v('nombre')}`, `Teléfono: ${v('telefono')}`, `Zona: ${v('zona')}`, `Tipo de obra: ${v('obra')}`);
      const pref = $('[name="preferencia"]:checked', form);
      if (pref) l.push(`Prefiero que me contactéis por: ${pref.value}`);
      if (v('email')) l.push(`Email: ${v('email')}`);
    }
    if (v('mensaje')) l.push('', v('mensaje'));
    return l.join('\n');
  }

  function iniciarFormulario(form) {
    const tipo = form.dataset.form;
    const estado = $('[data-form-estado]', form);
    const campos = $$('input:not([type="radio"]), select, textarea', form).filter((c) => c.name && c.name !== 'mensaje');
    const visible = (c) => !c.closest('[hidden]');
    let via = 'whatsapp';
    let conResumen = false; // tras un envío fallido, el resumen se actualiza al corregir

    const nombreCampo = (c) => {
      const lab = $(`label[for="${c.id}"]`, form);
      return lab ? lab.textContent.replace(/\(opcional\)/i, '').trim().toLowerCase() : c.name;
    };
    function pintarResumen(errores) {
      if (!errores.length) { estado.innerHTML = ''; conResumen = false; return; }
      estado.innerHTML = `<p class="es-error">Falta completar ${errores.length === 1 ? 'un campo' : `${errores.length} campos`}: ${esc(errores.map(nombreCampo).join(', '))}.</p>`;
    }
    const actualizarResumen = () => {
      if (conResumen) pintarResumen(campos.filter((c) => visible(c) && c.getAttribute('aria-invalid') === 'true'));
    };

    campos.forEach((c) => {
      c.addEventListener('blur', () => { if (visible(c)) { marcarError(c, validarCampo(c, form)); actualizarResumen(); } });
      const revalidar = () => {
        if (c.getAttribute('aria-invalid') === 'true') { marcarError(c, validarCampo(c, form)); actualizarResumen(); }
      };
      c.addEventListener('input', revalidar);
      c.addEventListener('change', revalidar);
    });

    const campoEmail = $('[data-campo-email]', form);
    if (campoEmail) {
      const inputEmail = $('input', campoEmail);
      $$('[name="preferencia"]', form).forEach((r) => r.addEventListener('change', () => {
        const pref = $('[name="preferencia"]:checked', form);
        const mostrar = !!pref && pref.value === 'Email';
        campoEmail.hidden = !mostrar;
        inputEmail.required = mostrar;
        if (!mostrar) { marcarError(inputEmail, ''); actualizarResumen(); }
      }));
    }

    $$('[data-enviar]', form).forEach((b) => b.addEventListener('click', () => { via = b.dataset.enviar; }));

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (e.submitter && e.submitter.dataset.enviar) via = e.submitter.dataset.enviar;
      const errores = [];
      campos.filter(visible).forEach((c) => {
        const m = validarCampo(c, form);
        marcarError(c, m);
        if (m) errores.push(c);
      });
      if (errores.length) {
        conResumen = true;
        pintarResumen(errores);
        errores[0].focus();
        return;
      }
      conResumen = false;
      const mensaje = componerMensaje(tipo, form);
      const ok = (html) => `<p class="es-ok"><svg class="ico" aria-hidden="true" focusable="false"><use href="#i-ok"/></svg><span>${html}</span></p>`;
      if (via === 'email') {
        const asunto = tipo === 'trabaja' ? 'Quiero trabajar con Aquareforma' : 'Presupuesto desde la web';
        const url = `mailto:${EMAIL}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(mensaje)}`;
        estado.innerHTML = ok(`Abriendo tu correo con el mensaje escrito. Si no se abre, <a href="${esc(url)}" data-enlace-envio>envíalo desde aquí</a> o escribe a ${EMAIL}.`);
        window.location.href = url;
      } else {
        const url = waURL(mensaje);
        estado.innerHTML = ok(`Hemos abierto WhatsApp con tu mensaje: solo tienes que enviarlo. Si no se ha abierto, <a href="${esc(url)}" target="_blank" rel="noopener" data-enlace-envio>ábrelo desde aquí</a>.`);
        window.open(url, '_blank', 'noopener');
      }
    });
  }

  /* =========================================================================
     ACCESO RÁPIDO EN MÓVIL: se aparta mientras se ven los botones del inicio
     (mismas acciones), para no taparlos. El resto del tiempo, siempre a mano.
     ========================================================================= */
  function iniciarFlotante() {
    const flotante = $('.flotante');
    const cta = $('.hero__cta');
    if (!flotante || !cta || !('IntersectionObserver' in window)) return;
    const r = cta.getBoundingClientRect();
    flotante.classList.toggle('is-apartado', r.top < window.innerHeight && r.bottom > 0);
    new IntersectionObserver((entradas) => {
      flotante.classList.toggle('is-apartado', entradas[entradas.length - 1].isIntersecting);
    }).observe(cta);
  }

  /* =========================================================================
     ARRANQUE
     ========================================================================= */
  function iniciar() {
    pintarPrecios();
    const cab = iniciarCabecera();
    const hero = iniciarHero();
    const galeria = iniciarGaleria();
    const visor = crearVisor(galeria);
    if (galeria) galeria.alAbrir = visor.abrir;
    $$('[data-comparador]').forEach((el) => {
      if (el.classList.contains('comparador--hero')) return;
      aplicarPareja(el);
      new Comparador(el);
    });
    const pasos = iniciarPasos();
    const servicios = iniciarServicios();
    const metodo = iniciarMetodo();
    $$('[data-form]').forEach(iniciarFormulario);
    iniciarFlotante();

    let pendiente = false;
    const alDesplazar = () => {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => {
        pendiente = false;
        if (cab) cab.actualizar();
        if (pasos) pasos.actualizar();
        if (servicios) servicios.actualizar();
        if (metodo) metodo.actualizar();
      });
    };
    window.addEventListener('scroll', alDesplazar, { passive: true });

    let anchoPrevio = window.innerWidth;
    let tRes = 0;
    window.addEventListener('resize', () => {
      clearTimeout(tRes);
      tRes = setTimeout(() => {
        // En móvil la barra del navegador cambia el alto al hacer scroll: solo rehacemos el titular si cambia el ancho.
        if (hero && (window.innerWidth !== anchoPrevio || window.innerWidth >= 1100)) hero.maquetar();
        anchoPrevio = window.innerWidth;
        if (pasos) pasos.medir();
        alDesplazar();
      }, 140);
    });
    alDesplazar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
