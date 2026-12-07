/* =====================================================================
   Aquareforma · Propuesta 4 «Costa del Sol» — INTERACCIÓN
   Script clásico: funciona abriendo index.html con doble clic (file://).
   Datos y textos en js/datos.js · inglés (opcional) en js/i18n-en.js
   ===================================================================== */
(function () {
  'use strict';

  const D = window.AQF_DATOS;
  if (!D) return;
  const EN = window.AQF_EN || null; // sin js/i18n-en.js la web queda solo en español

  const TEL_WA = '34698930488';
  const EMAIL = 'dwvg2025@hotmail.com';
  const CLAVE_IDIOMA = 'aqf-idioma';
  // Leaflet 1.9.4 (mapa). Se carga solo cuando el mapa está a punto de verse.
  const LEAFLET = {
    css: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css',
    js: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js',
    cssSri: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=',
    jsSri: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='
  };

  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.prototype.slice.call((c || document).querySelectorAll(s));
  const mqReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reducido = () => mqReducido.matches;

  let idioma = 'es';
  let zona = ''; // '' · id de ZONAS · 'provincia' · 'cercana'
  const ZONA_POR_ID = {};
  D.ZONAS.forEach((z) => { ZONA_POR_ID[z.id] = z; });

  /* ---------- Textos ---------- */
  const enIngles = () => idioma === 'en' && !!EN;
  const T = () => (enIngles() ? EN.din : D.TEXTOS);
  const grupoDe = (g) => (enIngles() ? EN.grupos[g] : D.GRUPOS[g]);
  const rellenar = (s, datos) => String(s).replace(/\{(\w+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(datos, k) ? datos[k] : m));
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
  // Rangos como «L–S», «8–18» o «24–48» no se parten al final de una línea (une con U+2060)
  const UNION = String.fromCharCode(0x2060);
  const sinCorte = (s) => String(s).replace(/(\S)–(?=\S)/g, '$1' + UNION + '–' + UNION);

  /* =====================================================================
     1. IDIOMA (ES/EN)
     Cada elemento con data-i18n guarda su texto español original; el
     inglés sale de window.AQF_EN.t. data-i18n-attr="attr:clave;attr:clave".
     ===================================================================== */
  const originales = new WeakMap();
  const paresAttr = (el) => el.getAttribute('data-i18n-attr').split(';')
    .map((p) => p.split(':').map((s) => s.trim()))
    .filter((p) => p[0] && p[1]);

  function guardarOriginales() {
    $$('[data-i18n]').forEach((el) => { originales.set(el, { html: el.innerHTML, attrs: {} }); });
    $$('[data-i18n-attr]').forEach((el) => {
      const o = originales.get(el) || { html: null, attrs: {} };
      paresAttr(el).forEach((p) => { o.attrs[p[0]] = el.getAttribute(p[0]); });
      originales.set(el, o);
    });
  }

  function traducirPagina() {
    const en = enIngles();
    $$('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      const o = originales.get(el);
      if (en) {
        if (Object.prototype.hasOwnProperty.call(EN.t, k)) el.innerHTML = EN.t[k];
        else console.warn('[i18n] Falta la traducción de', k);
      } else if (o && o.html !== null) {
        el.innerHTML = o.html;
      }
    });
    $$('[data-i18n-attr]').forEach((el) => {
      const o = originales.get(el);
      paresAttr(el).forEach((p) => {
        const attr = p[0], k = p[1];
        if (en) {
          if (Object.prototype.hasOwnProperty.call(EN.t, k)) el.setAttribute(attr, EN.t[k]);
          else console.warn('[i18n] Falta la traducción de', k);
        } else if (o && o.attrs[attr] != null) {
          el.setAttribute(attr, o.attrs[attr]);
        }
      });
    });
    $$('[data-solo]').forEach((el) => { el.hidden = el.getAttribute('data-solo') !== idioma; });
    document.documentElement.lang = idioma;
    document.title = T().titulo;
    const desc = $('meta[name="description"]');
    if (desc) desc.setAttribute('content', T().descripcion);
    $$('.idioma__btn').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === idioma)));
  }

  function cambiarIdioma(nuevo, guardar) {
    idioma = nuevo === 'en' && EN ? 'en' : 'es';
    traducirPagina();
    pintarPrecios();
    pintarPanel();
    actualizarWa();
    if (comparador) comparador.traducir();
    estadoHorario();
    retraducirAvisos();
    if (mapa) mapa.traducir();
    if (mapaFallo) mostrarFalloMapa();
    pestanaSegunIdioma();
    bordesPestanas(); // los nombres de las pestañas cambian de largo con el idioma
    if (guardar) { try { localStorage.setItem(CLAVE_IDIOMA, idioma); } catch (e) { /* modo privado */ } }
  }

  /* =====================================================================
     2. PRECIOS (desde PRECIOS de js/datos.js)
     ===================================================================== */
  function num(n) {
    const loc = enIngles() ? 'en-GB' : 'es-ES';
    let s;
    try { s = new Intl.NumberFormat(loc, { maximumFractionDigits: 1, useGrouping: 'always' }).format(n); }
    catch (e) { s = new Intl.NumberFormat(loc, { maximumFractionDigits: 1 }).format(n); }
    // Respaldo: navegadores que no agrupan los miles de 4 cifras en español (4500 → 4.500)
    if (Math.abs(n) >= 1000 && /^\d{4}(?:[.,]\d+)?$/.test(s)) s = s.replace(/^(\d)(\d{3})/, '$1' + (enIngles() ? ',' : '.') + '$2');
    return s;
  }
  function euros(a, b, porM2) {
    const r = b != null && b !== a ? sinCorte(num(a) + '–' + num(b)) : num(a);
    const u = porM2 ? '/m²' : '';
    return enIngles() ? '€' + r + u : r + ' €' + u; // espacio de no separación: «4.500 €» nunca se parte en dos líneas
  }
  const centenas = (v) => Math.round(v / 100) * 100;

  function rangoPrecio(k) {
    const p = D.PRECIOS[k], R = D.REFERENCIA;
    if (k === 'bano' || k === 'cocina') {
      const m2 = k === 'bano' ? R.banoM2 : R.cocinaM2;
      return euros(centenas(p.base[0] + p.porM2[0] * m2[0]), centenas(p.base[1] + p.porM2[1] * m2[1]));
    }
    if (k === 'piscina') {
      const sup = R.piscinaLargo * R.piscinaAncho;
      const f = p.factorTipo.clasica;
      return euros(centenas(p.porM2Lamina[0] * sup * f), centenas(p.porM2Lamina[1] * sup * f));
    }
    if (p.fijo) return euros(p.fijo[0], p.fijo[1]);
    if (p.porM2) return euros(p.porM2[0], p.porM2[1], true);
    if (p.desde != null) return rellenar(T().precios.desde, { n: euros(p.desde) });
    return '';
  }
  function nombrePrecio(k) {
    if (k === 'piscina') return rellenar(T().precios.piscina, { l: num(D.REFERENCIA.piscinaLargo), a: num(D.REFERENCIA.piscinaAncho) });
    return enIngles() && EN.precios[k] ? EN.precios[k] : D.PRECIOS[k].nombre;
  }
  function referenciaPrecio(k) {
    const R = D.REFERENCIA, t = T().precios;
    if (k === 'bano') return rellenar(t.refBano, { a: num(R.banoM2[0]), b: num(R.banoM2[1]) });
    if (k === 'cocina') return rellenar(t.refCocina, { a: num(R.cocinaM2[0]), b: num(R.cocinaM2[1]) });
    return '';
  }
  function pintarPrecios() {
    const tabla = $('#tabla-precios');
    if (tabla) {
      tabla.innerHTML = D.TABLA_PRECIOS.map((k) => {
        const ref = referenciaPrecio(k);
        return '<tr><th scope="row">' + escapar(nombrePrecio(k)) +
          (ref ? '<span class="precios__ref">' + escapar(ref) + '</span>' : '') +
          '</th><td>' + escapar(rangoPrecio(k)) + '</td></tr>';
      }).join('');
    }
    const dl = $('#precios-piscina');
    if (dl) {
      dl.innerHTML = D.PRECIOS_PISCINA.map((k) =>
        '<div><dt>' + escapar(nombrePrecio(k)) + '</dt><dd>' + escapar(rangoPrecio(k)) + '</dd></div>').join('');
    }
  }

  /* =====================================================================
     3. WHATSAPP: cada botón lleva el mensaje de su sección, en el idioma
        elegido y con la zona puesta.
     ===================================================================== */
  function lugarActual() {
    if (zona === 'provincia' || zona === 'cercana') return T().lugar[zona];
    return ZONA_POR_ID[zona] ? ZONA_POR_ID[zona].nombre : '';
  }
  function mensajeWa(tipo) {
    const t = T(), lugar = lugarActual();
    const datos = {
      lugar: lugar,
      enLugar: lugar ? t.enPre + lugar : '',
      enLugarOCosta: lugar ? t.enPre.trim() + ' ' + lugar : t.costa
    };
    if (tipo === 'general' && lugar) return rellenar(t.wa.generalZona, datos);
    if (tipo === 'plan' && lugar) return rellenar(t.wa.planZona, datos);
    return rellenar(t.wa[tipo] || t.wa.general, datos);
  }
  const urlWa = (texto) => 'https://wa.me/' + TEL_WA + '?text=' + encodeURIComponent(texto);

  function actualizarWa() {
    $$('[data-wa]').forEach((a) => { a.href = urlWa(mensajeWa(a.getAttribute('data-wa'))); });
    const z = ZONA_POR_ID[zona];
    const etiqueta = z ? rellenar(T().cta.waDesde, { zona: z.nombre }) : T().cta.wa;
    $$('[data-wa-label]').forEach((s) => { s.textContent = etiqueta; });
  }

  // Al elegir zona, los botones que la llevan escrita lo confirman con un pulso (CSS .is-aviso)
  function avisarWa() {
    if (reducido()) return;
    $$('[data-wa-label]').forEach((s) => {
      const b = s.closest('.btn--wa');
      if (!b) return;
      b.classList.remove('is-aviso');
      void b.offsetWidth; // reinicia la animación si ya estaba
      b.classList.add('is-aviso');
    });
  }
  document.addEventListener('animationend', (e) => {
    if (e.animationName === 'wa-aviso' && e.target.classList) e.target.classList.remove('is-aviso');
  });

  /* =====================================================================
     4. ZONA ELEGIDA: el mismo estado para el mapa, la lista, los
        desplegables, el panel y todos los botones de WhatsApp.
     ===================================================================== */
  const ICO_GOTA = '<svg class="ico" aria-hidden="true"><use href="#i-gota"/></svg>';
  const ICO_WA = '<svg class="ico" aria-hidden="true"><use href="#i-wa"/></svg>';

  // Foto del lugar en el panel (FOTOS_LUGAR en js/datos.js): la de la zona, la de su comarca o la de Málaga
  const urlFoto = (id, w) => 'https://images.unsplash.com/photo-' + id + '?w=' + w + '&q=70&auto=format&fit=crop';
  function pintarFotoLugar() {
    const img = $('.panel-zona__foto img');
    if (!img || !D.FOTOS_LUGAR) return;
    const z = ZONA_POR_ID[zona];
    const clave = D.FOTOS_LUGAR[zona] ? zona : z && D.FOTOS_LUGAR[z.grupo] ? z.grupo : 'defecto';
    const f = D.FOTOS_LUGAR[clave];
    img.alt = enIngles() && EN.fotos && EN.fotos[clave] ? EN.fotos[clave] : f.alt;
    if (img.getAttribute('data-foto') === clave) return;
    img.setAttribute('data-foto', clave);
    img.style.objectPosition = f.pos || '';
    if (!reducido()) {
      img.classList.add('is-cambiando');
      const fin = () => img.classList.remove('is-cambiando');
      img.addEventListener('load', fin, { once: true });
      img.addEventListener('error', fin, { once: true });
      setTimeout(fin, 2500);
    }
    img.srcset = urlFoto(f.id, 480) + ' 480w, ' + urlFoto(f.id, 820) + ' 820w, ' + urlFoto(f.id, 1200) + ' 1200w';
    img.src = urlFoto(f.id, 820);
  }

  function pintarPanel() {
    const panel = $('#panel-zona-cuerpo') || $('#panel-zona');
    if (!panel) return;
    pintarFotoLugar();
    const t = T(), p = t.panel, z = ZONA_POR_ID[zona];
    const lista = (items) => '<ul class="panel-zona__lista">' +
      items.map((i) => '<li>' + ICO_GOTA + '<span>' + escapar(sinCorte(i)) + '</span></li>').join('') + '</ul>';
    const botonWa = '<a class="btn btn--wa" data-wa="general" href="' + escapar(urlWa(mensajeWa('general'))) +
      '" target="_blank" rel="noopener">' + ICO_WA + '<span data-wa-label></span></a>';
    const volver = '<button type="button" class="enlace-btn panel-zona__volver" data-zona-todas>' + escapar(t.cta.verTodo) + '</button>';
    let html;
    if (z) {
      const g = grupoDe(z.grupo);
      html = '<p class="panel-zona__grupo">' + escapar(g.nombre) + '</p>' +
        '<h3 class="panel-zona__titulo"><span class="panel-zona__pre">' + escapar(p.pre) + ' </span>' + escapar(z.nombre) + '</h3>' +
        '<p class="panel-zona__desc">' + escapar(g.desc) + '</p>' +
        '<p class="panel-zona__sub">' + escapar(p.sub) + '</p>' + lista(g.trabajos) +
        '<div class="panel-zona__acciones">' + botonWa + volver + '</div>';
    } else if (zona === 'provincia' || zona === 'cercana') {
      const c = zona === 'provincia' ? 'prov' : 'cerc';
      html = '<p class="panel-zona__grupo">' + escapar(p[c + 'Grupo']) + '</p>' +
        '<h3 class="panel-zona__titulo">' + escapar(p[c + 'Titulo']) + '</h3>' +
        '<p class="panel-zona__desc">' + escapar(p[c + 'Desc']) + '</p>' + lista(p.defLista) +
        '<div class="panel-zona__acciones">' + botonWa + volver + '</div>';
    } else {
      html = '<p class="panel-zona__grupo">' + escapar(p.defGrupo) + '</p>' +
        '<h3 class="panel-zona__titulo">' + escapar(p.defTitulo) + '</h3>' +
        '<p class="panel-zona__desc">' + escapar(p.defDesc) + '</p>' + lista(p.defLista) +
        '<p class="panel-zona__pista">' + escapar(p.defPista) + '</p>' +
        '<div class="panel-zona__acciones">' + botonWa + '</div>';
    }
    const conFoco = panel.contains(document.activeElement);
    panel.innerHTML = html;
    // Si el foco estaba dentro (p. ej. en «Ver toda la provincia» del panel), ese botón ya no existe:
    // el foco pasa al título del panel en vez de perderse en <body>.
    if (conFoco) {
      const titulo = $('.panel-zona__titulo', panel);
      if (titulo) { titulo.setAttribute('tabindex', '-1'); titulo.focus(); }
    }
  }

  function anunciarZona() {
    const aviso = $('#zona-aviso');
    if (!aviso) return;
    const p = T().panel, z = ZONA_POR_ID[zona];
    aviso.textContent = z ? p.pre + ' ' + z.nombre
      : zona === 'provincia' ? p.provTitulo
      : zona === 'cercana' ? p.cercTitulo
      : p.defTitulo;
  }

  function setZona(id, origen) {
    if (id !== 'provincia' && id !== 'cercana' && !ZONA_POR_ID[id]) id = '';
    const cambia = id !== zona;
    zona = id;
    $$('[data-zona-select]').forEach((s) => { if (s.value !== id) s.value = id; });
    $$('.chip[data-zona]').forEach((c) => c.setAttribute('aria-pressed', String(c.getAttribute('data-zona') === id)));
    pintarPanel();
    actualizarWa();
    if (origen && cambia) avisarWa();
    if (origen) anunciarZona();
    if (mapa) mapa.actualizar(true);
    const ct = $('#ct-zona');
    if (ct && ct.closest('.campo').classList.contains('is-error')) validarCampo(ct);
    if (origen === 'lista') llevarAlMapa(); // con teclado no: el foco se quedaría fuera de la pantalla
  }

  // La lista queda debajo del mapa: al elegir zona, subimos para ver la gota y el panel (si no se ven ya).
  function llevarAlMapa() {
    const destino = mapa ? $('.mapa-marco') : $('#panel-zona');
    if (!destino) return;
    const r = destino.getBoundingClientRect();
    const cab = $('#cabecera') ? $('#cabecera').offsetHeight : 64;
    if (r.top >= cab && r.top < window.innerHeight * 0.35) return;
    destino.scrollIntoView({ behavior: reducido() ? 'auto' : 'smooth', block: 'start' });
  }

  function iniciarZonas() {
    document.addEventListener('click', (e) => {
      // detail 0: pulsado con Intro o Espacio. El panel se actualiza y #zona-aviso lo anuncia, sin mover la página.
      const origen = e.detail === 0 ? 'teclado' : 'lista';
      const chip = e.target.closest('.chip[data-zona]');
      if (chip) {
        const id = chip.getAttribute('data-zona');
        setZona(zona === id ? '' : id, origen);
        return;
      }
      if (e.target.closest('[data-zona-todas]')) setZona('', origen);
    });
    $$('[data-zona-select]').forEach((s) => s.addEventListener('change', () => setZona(s.value, 'select')));

    // Lista ↔ mapa: al pasar por una zona de la lista (o enfocarla con el teclado) se ilumina su gota,
    // y si su nombre no cabe en el mapa, la gota lo enseña. Así se encuentra el pueblo entre gotas juntas.
    const conRaton = window.matchMedia('(hover: hover)');
    const resaltarChip = (e, si) => {
      const chip = e.target && e.target.closest ? e.target.closest('.chip[data-zona]') : null;
      if (chip && mapa && mapa.resaltar) mapa.resaltar(chip.getAttribute('data-zona'), si);
    };
    document.addEventListener('mouseover', (e) => { if (conRaton.matches) resaltarChip(e, true); });
    document.addEventListener('mouseout', (e) => { if (conRaton.matches) resaltarChip(e, false); });
    document.addEventListener('focusin', (e) => resaltarChip(e, true));
    document.addEventListener('focusout', (e) => resaltarChip(e, false));
  }

  /* =====================================================================
     5. MAPA: la costa como un cartel de dos tintas
        Leaflet + teselas de OpenStreetMap repintadas píxel a píxel en el
        navegador: tierra encalada, mar turquesa (más hondo mar adentro),
        la costa en tinta y el sol calentando la provincia. Encima, los
        nombres de las zonas en Young Serif, colocados sin pisarse.
     ===================================================================== */
  let mapa = null;
  let mapaFallo = false;

  function mostrarFalloMapa() {
    const estado = $('#mapa-estado');
    if (!estado) return;
    estado.removeAttribute('data-i18n');
    estado.textContent = T().mapa.error;
    estado.classList.remove('is-oculto');
  }

  function cargarLeaflet(listo) {
    if (window.L && window.L.map) { listo(); return; }
    const fallo = () => { mapaFallo = true; mostrarFalloMapa(); };
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = LEAFLET.css;
    css.integrity = LEAFLET.cssSri;
    css.crossOrigin = 'anonymous';
    const propio = $('link[href="css/styles.css"]');
    document.head.insertBefore(css, propio || null); // antes de styles.css para que mandemos nosotros
    const js = document.createElement('script');
    js.src = LEAFLET.js;
    js.integrity = LEAFLET.jsSri;
    js.crossOrigin = 'anonymous';
    js.async = true;
    js.onload = () => { if (window.L && window.L.map) listo(); else fallo(); };
    js.onerror = fallo;
    document.head.appendChild(js);
  }

  function iniciarMapaPerezoso() {
    const marco = $('.mapa-marco');
    if (!marco || !$('#mapa')) return;
    const arrancar = () => cargarLeaflet(() => {
      try { crearMapa(); } catch (err) { mapaFallo = true; mostrarFalloMapa(); if (window.console) console.error(err); }
    });
    if (!('IntersectionObserver' in window)) { arrancar(); return; }
    const io = new IntersectionObserver((ents) => {
      if (ents.some((e) => e.isIntersecting)) { io.disconnect(); arrancar(); }
    }, { rootMargin: '700px 0px' });
    io.observe(marco);
  }

  /* ---------- Las dos tintas ---------- */
  const TINTAS = {
    cal: [252, 253, 252],     // tierra encalada
    sol: [255, 197, 49],      // --sol: el halo de «toda la provincia»
    agua: [160, 224, 234],    // mar junto a la orilla
    hondo: [46, 156, 194],    // mar adentro
    espuma: [222, 246, 248],  // franja clara pegada a la costa
    tinta: [5, 48, 74]        // --abismo: trazo de costa
  };
  // Costa aproximada (lng, lat) de Tarifa a Motril: solo sirve para oscurecer el mar según se aleja de la orilla
  const COSTA = [[-5.6, 36.0], [-5.35, 36.15], [-5.27, 36.29], [-5.24, 36.35], [-5.146, 36.422], [-4.99, 36.48],
    [-4.885, 36.507], [-4.74, 36.49], [-4.62, 36.535], [-4.545, 36.595], [-4.495, 36.617], [-4.46, 36.66], [-4.415, 36.712],
    [-4.27, 36.716], [-4.09, 36.737], [-3.876, 36.745], [-3.74, 36.73], [-3.52, 36.72], [-3.0, 36.72]];
  function latCosta(lng) {
    if (lng <= COSTA[0][0]) return COSTA[0][1];
    for (let i = 1; i < COSTA.length; i++) {
      const a = COSTA[i - 1], b = COSTA[i];
      if (lng <= b[0]) return a[1] + (b[1] - a[1]) * (lng - a[0]) / (b[0] - a[0]);
    }
    return COSTA[COSTA.length - 1][1];
  }

  const LADO = 256, PIX = LADO * LADO, LADO1 = LADO + 1;
  let memoria = null; // buffers compartidos: las teselas se procesan de una en una
  function trabajo() {
    if (!memoria) {
      memoria = {
        clase: new Uint8Array(PIX), agua: new Uint8Array(PIX), fr: new Float32Array(PIX),
        alfa: new Float32Array(PIX), peso: new Float32Array(PIX), visto: new Uint8Array(PIX), cola: new Int32Array(PIX),
        iw: new Int32Array(LADO1 * LADO1), is: new Int32Array(LADO1 * LADO1),
        lat: new Float64Array(LADO), costa: new Float64Array(LADO)
      };
    }
    return memoria;
  }

  // Suma de una caja [x0, x1) × [y0, y1) en una imagen integral (filas ya multiplicadas por LADO1)
  const caja = (I, x0, x1, f0, f1) => I[f1 + x1] - I[f0 + x1] - I[f1 + x0] + I[f0 + x0];

  // px: RGBA de la tesela de OSM (se reescribe). m: buffers con lat por fila y lat de la costa por columna.
  // sol: centro y radio del halo en px de la tesela.
  function dosTintas(px, m, sol) {
    const clase = m.clase, agua = m.agua, fr = m.fr, alfa = m.alfa, peso = m.peso, iw = m.iw, is = m.is;
    // 1. Clasificar: 0 tierra · 1 agua · 2 dudoso (letras, calles blancas, lindes, vías) · 3 borde mezclado.
    //    alfa: cuánto mar hay en el píxel según la mezcla de colores de OSM (sirve para suavizar la costa).
    for (let i = 0, p = 0; i < PIX; i++, p += 4) {
      const r = px[p], g = px[p + 1], b = px[p + 2], bmr = b - r;
      let c = 0;
      if (bmr > 34) c = b > 185 && g > 170 ? 1 : 2;
      else if (bmr > 6) c = g > 195 && b > 210 ? 3 : 2; // mezcla clara tierra/mar (no letras sobre el mar)
      else {
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        // grises oscuros (letras, vías), blanco (calles, halos de letras) y magenta (lindes); los grises claros son pueblos: tierra
        if ((mx - mn < 18 && mx < 200) || mn >= 247 || (g < r - 25 && g < b - 25)) c = 2;
      }
      clase[i] = c;
      const a = (bmr + 9) / 62;
      alfa[i] = a < 0 ? 0 : a > 1 ? 1 : a;
    }
    // 2. fr: cuánto mar hay alrededor (ventana de 15 × 15 px, solo píxeles seguros). Mide la orilla.
    for (let y = 0; y < LADO; y++) {
      let fw = 0, fs = 0;
      const o = y * LADO, k0 = y * LADO1 + 1, k1 = k0 + LADO1;
      for (let x = 0; x < LADO; x++) {
        const c = clase[o + x];
        if (c === 1) fw++;
        if (c < 2) fs++;
        iw[k1 + x] = iw[k0 + x] + fw;
        is[k1 + x] = is[k0 + x] + fs;
      }
    }
    const R = 7;
    for (let y = 0; y < LADO; y++) {
      const f0 = (y > R ? y - R : 0) * LADO1, f1 = (y + R + 1 < LADO ? y + R + 1 : LADO) * LADO1;
      for (let x = 0; x < LADO; x++) {
        const x0 = x > R ? x - R : 0, x1 = x + R + 1 < LADO ? x + R + 1 : LADO;
        const ns = caja(is, x0, x1, f0, f1);
        fr[y * LADO + x] = ns ? caja(iw, x0, x1, f0, f1) / ns : 0;
      }
    }
    // 3. Lo dudoso toma la clase del píxel seguro más cercano: búsqueda en anchura desde todos a la vez.
    //    Así cada decisión es local y dos teselas vecinas coinciden en su borde.
    const visto = m.visto, cola = m.cola;
    let n = 0;
    for (let i = 0; i < PIX; i++) {
      const c = clase[i];
      if (c === 2) { agua[i] = 2; continue; }
      agua[i] = c === 1 || (c === 3 && alfa[i] >= 0.5) ? 1 : 0;
      cola[n++] = i;
    }
    for (let k = 0; k < n; k++) {
      const i = cola[k], v = agua[i], x = i & 255;
      if (x > 0 && agua[i - 1] === 2) { agua[i - 1] = v; cola[n++] = i - 1; }
      if (x < 255 && agua[i + 1] === 2) { agua[i + 1] = v; cola[n++] = i + 1; }
      if (i >= LADO && agua[i - LADO] === 2) { agua[i - LADO] = v; cola[n++] = i - LADO; }
      if (i < PIX - LADO && agua[i + LADO] === 2) { agua[i + LADO] = v; cola[n++] = i + LADO; }
    }
    for (let i = 0; i < PIX; i++) if (agua[i] === 2) agua[i] = 0; // tesela sin nada seguro: tierra
    // …y la tierra que no toca tierra firme (letras de colores y halos sobre el mar) vuelve al mar.
    //    Tierra firme: tierra segura rodeada sobre todo de tierra, o tierra en el borde de la tesela.
    n = 0;
    for (let i = 0; i < PIX; i++) {
      const x = i & 255, y = i >> 8;
      visto[i] = 0;
      if (!agua[i] && fr[i] < 0.55 && (clase[i] === 0 || x === 0 || y === 0 || x === 255 || y === 255)) { visto[i] = 1; cola[n++] = i; }
    }
    for (let k = 0; k < n; k++) {
      const i = cola[k], x = i & 255;
      if (x > 0 && !agua[i - 1] && !visto[i - 1]) { visto[i - 1] = 1; cola[n++] = i - 1; }
      if (x < 255 && !agua[i + 1] && !visto[i + 1]) { visto[i + 1] = 1; cola[n++] = i + 1; }
      if (i >= LADO && !agua[i - LADO] && !visto[i - LADO]) { visto[i - LADO] = 1; cola[n++] = i - LADO; }
      if (i < PIX - LADO && !agua[i + LADO] && !visto[i + LADO]) { visto[i + LADO] = 1; cola[n++] = i + LADO; }
    }
    for (let i = 0; i < PIX; i++) if (!agua[i] && !visto[i]) agua[i] = 1;
    // 4. Peso del mar en cada píxel: 0 o 1 dentro; en la orilla, la mezcla original de OSM (costa suave)
    for (let y = 0; y < LADO; y++) {
      const fa = (y > 0 ? y - 1 : 0) * LADO, fc = y * LADO, fb = (y < LADO - 1 ? y + 1 : LADO - 1) * LADO;
      for (let x = 0; x < LADO; x++) {
        const xa = x > 0 ? x - 1 : 0, xb = x < LADO - 1 ? x + 1 : LADO - 1;
        const s = agua[fa + xa] + agua[fa + x] + agua[fa + xb] + agua[fc + xa] + agua[fc + x] + agua[fc + xb] +
          agua[fb + xa] + agua[fb + x] + agua[fb + xb];
        const i = fc + x;
        peso[i] = s === 0 ? 0 : s === 9 ? 1 : clase[i] === 2 ? s / 9 : alfa[i];
      }
    }
    // 5. Pintar: tierra (con el sol encima) y mar (hondura, espuma y trazo de costa)
    const C = TINTAS, cal = C.cal, so = C.sol, ag = C.agua, ho = C.hondo, es = C.espuma, ti = C.tinta;
    const sr = sol.r, sr2 = sr * sr;
    for (let y = 0; y < LADO; y++) {
      const fa = (y > 0 ? y - 1 : 0) * LADO, fc = y * LADO, fb = (y < LADO - 1 ? y + 1 : LADO - 1) * LADO;
      const dys = y - sol.y, dy2 = dys * dys, latY = m.lat[y];
      for (let x = 0; x < LADO; x++) {
        const i = fc + x, p = i * 4, w = peso[i];
        let r = 0, g = 0, b = 0;
        if (w < 1) {
          let lr = cal[0], lg = cal[1], lb = cal[2];
          const dxs = x - sol.x, d2 = dxs * dxs + dy2;
          if (d2 < sr2) {
            const u = Math.sqrt(d2) / sr;
            const k = u < 0.62 ? 0.36 - 0.19 * u / 0.62 : 0.17 * (1 - u) / 0.38;
            lr += (so[0] - lr) * k; lg += (so[1] - lg) * k; lb += (so[2] - lb) * k;
          }
          r = lr * (1 - w); g = lg * (1 - w); b = lb * (1 - w);
        }
        if (w > 0) {
          let f = (m.costa[x] - latY) * 4.27; // 111 km por grado: a 26 km de la orilla, mar hondo
          f = f <= 0 ? 0 : f >= 1 ? 1 : f * (2 - f);
          let wr = ag[0] + (ho[0] - ag[0]) * f, wg = ag[1] + (ho[1] - ag[1]) * f, wb = ag[2] + (ho[2] - ag[2]) * f;
          const e = (0.92 - fr[i]) * 1.6;
          if (e > 0) {
            const k = (e > 1 ? 1 : e) * 0.5;
            wr += (es[0] - wr) * k; wg += (es[1] - wg) * k; wb += (es[2] - wb) * k;
          }
          r += wr * w; g += wg * w; b += wb * w;
          // Trazo de costa, suavizado: donde el mar toca tierra (los ríos estrechos se quedan sin trazo)
          if (w < 1 || fr[i] < 0.995) {
            const xa = x > 0 ? x - 1 : 0, xb = x < LADO - 1 ? x + 1 : LADO - 1;
            const s = (peso[fa + xa] + peso[fa + x] + peso[fa + xb] + peso[fc + xa] + w + peso[fc + xb] +
              peso[fb + xa] + peso[fb + x] + peso[fb + xb]) / 9;
            if (s < 1 && fr[i] > 0.25) {
              const t = (1 - s) * 2.5, k = (t > 1 ? 1 : t) * w * 0.74;
              r += (ti[0] - r) * k; g += (ti[1] - g) * k; b += (ti[2] - b) * k;
            }
          }
        }
        px[p] = r; px[p + 1] = g; px[p + 2] = b; px[p + 3] = 255;
      }
    }
  }

  function crearMapa() {
    const L = window.L;
    const el = $('#mapa');
    const tactil = window.matchMedia('(pointer: coarse)').matches;
    const sinMov = reducido();
    const map = L.map(el, {
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: false,          // la rueda sigue moviendo la página
      dragging: !tactil,               // en móvil, un dedo mueve la página…
      touchZoom: true,                 // …y dos dedos mueven el mapa
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      minZoom: 7,
      maxZoom: 14,
      zoomAnimation: !sinMov,
      fadeAnimation: !sinMov,
      markerZoomAnimation: !sinMov
    });
    const zoom = L.control.zoom({ position: 'topright', zoomInTitle: T().mapa.acercar, zoomOutTitle: T().mapa.alejar }).addTo(map);
    const atrib = L.control.attribution({ prefix: '<a href="https://leafletjs.com">Leaflet</a>' }).addTo(map);
    let atribActual = T().mapa.atribucion;
    atrib.addAttribution(atribActual);

    // Teselas de OpenStreetMap. Para publicar con mucho tráfico, usar un proveedor con clave (ver nota en index.html).
    const URL_TESELAS = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    const SOL = { centro: L.latLng(36.68, -4.58), radio: 76000 }; // halo de «toda la provincia»
    const radioPx = (z) => {
      const c = map.project(SOL.centro, z);
      const e = map.project(L.latLng(SOL.centro.lat, SOL.centro.lng + SOL.radio / (111320 * Math.cos(SOL.centro.lat * Math.PI / 180))), z);
      return e.x - c.x;
    };
    const solTesela = (c) => {
      const s = map.project(SOL.centro, c.z);
      return { x: s.x - c.x * LADO, y: s.y - c.y * LADO, r: radioPx(c.z) };
    };
    const geoTesela = (c) => {
      const m = trabajo(), escala = LADO * Math.pow(2, c.z);
      for (let y = 0; y < LADO; y++) m.lat[y] = Math.atan(Math.sinh(Math.PI * (1 - 2 * (c.y * LADO + y + 0.5) / escala))) * 180 / Math.PI;
      for (let x = 0; x < LADO; x++) m.costa[x] = latCosta((c.x * LADO + x + 0.5) / escala * 360 - 180);
      return m;
    };

    const lectora = document.createElement('canvas');
    lectora.width = lectora.height = LADO;
    const ctxLectora = lectora.getContext('2d', { willReadFrequently: true });
    const filtroCanvas = !!ctxLectora && 'filter' in ctxLectora;

    // Las teselas se repintan de pocas en pocas (unos 12 ms seguidos como mucho) para no frenar la página
    const pendientes = [];
    let enMarcha = false;
    const procesar = () => {
      const t0 = performance.now();
      while (pendientes.length && performance.now() - t0 < 12) pendientes.shift()();
      if (pendientes.length) setTimeout(procesar, 0); else enMarcha = false;
    };
    const encolar = (tarea) => {
      pendientes.push(tarea);
      if (!enMarcha) { enMarcha = true; setTimeout(procesar, 0); }
    };

    const CapaCartel = L.GridLayer.extend({
      createTile: function (coords, hecho) {
        const lienzo = document.createElement('canvas');
        lienzo.width = lienzo.height = LADO;
        const url = L.Util.template(URL_TESELAS, coords);
        let listo = false;
        const fin = (err) => { if (!listo) { listo = true; hecho(err, lienzo); } };
        // Plan B (sin permiso CORS): la tesela se tiñe con el filtro SVG #filtro-mapa y el sol se pinta solo en la tierra
        const conFiltro = (img) => {
          try {
            const ctx = lienzo.getContext('2d');
            if (filtroCanvas) {
              ctx.filter = 'url(#filtro-mapa)';
              ctx.drawImage(img, 0, 0, LADO, LADO);
              ctx.filter = 'none';
              ctx.globalCompositeOperation = 'source-atop';
              const s = solTesela(coords);
              const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
              g.addColorStop(0, 'rgba(255, 197, 49, 0.36)');
              g.addColorStop(0.62, 'rgba(255, 197, 49, 0.17)');
              g.addColorStop(1, 'rgba(255, 197, 49, 0)');
              ctx.fillStyle = g;
              ctx.fillRect(0, 0, LADO, LADO);
            } else {
              ctx.drawImage(img, 0, 0, LADO, LADO);
              lienzo.classList.add('tesela-cruda'); // el CSS le pone #filtro-mapa
            }
            fin(null);
          } catch (err) { fin(err); }
        };
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => encolar(() => {
          try {
            ctxLectora.clearRect(0, 0, LADO, LADO);
            ctxLectora.drawImage(img, 0, 0, LADO, LADO);
            const datos = ctxLectora.getImageData(0, 0, LADO, LADO);
            dosTintas(datos.data, geoTesela(coords), solTesela(coords));
            lienzo.getContext('2d').putImageData(datos, 0, 0);
            fin(null);
          } catch (err) { conFiltro(img); }
        });
        img.onerror = () => {
          const otra = new Image();
          otra.onload = () => conFiltro(otra);
          otra.onerror = () => fin(new Error('tesela'));
          otra.src = url;
        };
        img.src = url;
        return lienzo;
      }
    });
    new CapaCartel({ maxZoom: 14, updateWhenZooming: false, className: 'capa-cartel' }).addTo(map);
    // Con updateWhenZooming: false, la capa solo cambia de nivel de teselas con un «zoom» que no sea de vuelo.
    // Si el último fotograma de flyTo ya cae en el zoom final, Leaflet no lo dispara y se quedan las teselas
    // del nivel anterior ampliadas (borrosas y con juntas). Al terminar cada zoom, se lo recordamos.
    map.on('zoomend', () => map.fire('zoom'));

    const limites = L.latLngBounds(D.ZONAS.map((z) => [z.lat, z.lng]));
    const margenes = () => {
      const w = el.clientWidth;
      return w >= 900 ? { paddingTopLeft: [70, 80], paddingBottomRight: [70, 90] } : { paddingTopLeft: [26, 56], paddingBottomRight: [26, 44] };
    };
    const encuadrar = (animar) => {
      if (animar && !reducido()) map.flyToBounds(limites, Object.assign({ duration: 1 }, margenes()));
      else map.fitBounds(limites, Object.assign({ animate: false }, margenes()));
    };
    encuadrar(false);

    // Borde del halo de «toda la provincia» (el sol ya está pintado en la tierra)
    L.circle(SOL.centro, {
      radius: SOL.radio, className: 'halo halo--borde', color: '#E3A912', weight: 1.5, dashArray: '2 7', fill: false, interactive: false
    }).addTo(map);

    const etiqueta = (latlng, clase, texto) => L.marker(latlng, {
      icon: L.divIcon({ className: 'etiqueta-mapa', html: '<span class="' + clase + '">' + escapar(texto) + '</span>', iconSize: null }),
      interactive: false, keyboard: false
    }).addTo(map);
    const SITIOS_MAR = [[36.4, -4.42], [36.28, -4.42], [36.3, -4.05], [36.2, -4.6]]; // por orden de preferencia
    const etiquetaMar = etiqueta(SITIOS_MAR[0], 'etiqueta-mar', T().mapa.mar);
    const etiquetaProv = etiqueta([36.93, -5.05], 'etiqueta-provincia', T().mapa.provincia);
    [etiquetaMar, etiquetaProv].forEach((m) => { const e = m.getElement(); if (e) e.setAttribute('aria-hidden', 'true'); });

    // Gotas (entran de oeste a este) y nombres de las zonas
    const opcionesTip = { className: 'tip-zona', direction: 'top', offset: [0, -2] };
    const marcadores = {};
    const rotulos = {};
    map.createPane('rotulos').style.zIndex = 550; // entre el halo y las gotas
    function foco(id, si) {
      const r = rotulos[id], m = marcadores[id];
      if (r) r.span.classList.toggle('is-foco', si);
      const e = m && m.getElement();
      if (e) e.classList.toggle('is-foco', si);
    }
    D.ZONAS.slice().sort((a, b) => a.lng - b.lng).forEach((z, i) => {
      const icono = L.divIcon({
        className: 'gota-icono',
        html: '<span class="gota" style="--i:' + i + '"><svg viewBox="0 0 26 34" aria-hidden="true" focusable="false">' +
          '<path d="M13 1.5C9.5 8.5 2.5 14 2.5 21.5a10.5 10.5 0 0 0 21 0C23.5 14 16.5 8.5 13 1.5Z"/>' +
          '<circle cx="13" cy="21.5" r="3.6"/></svg></span>',
        iconSize: [26, 34], iconAnchor: [13, 33], tooltipAnchor: [0, -33]
      });
      const m = L.marker([z.lat, z.lng], { icon: icono, keyboard: false, riseOnHover: true }).addTo(map);
      m.on('click', () => setZona(z.id, 'mapa'));
      m.on('mouseover', () => foco(z.id, true));
      m.on('mouseout', () => foco(z.id, false));
      const e = m.getElement();
      if (e) e.setAttribute('aria-hidden', 'true'); // con teclado se elige en la lista de zonas
      marcadores[z.id] = m;

      const r = L.marker([z.lat, z.lng], {
        pane: 'rotulos', keyboard: false, bubblingMouseEvents: false,
        icon: L.divIcon({
          className: 'rotulo-icono', iconSize: null,
          html: '<span class="rotulo rotulo--oculto' + (z.id === 'malaga' ? ' rotulo--capital' : '') + '" style="--i:' + i + '">' + escapar(z.nombre) + '</span>'
        })
      }).addTo(map);
      r.on('click', () => setZona(z.id, 'mapa'));
      r.on('mouseover', () => foco(z.id, true));
      r.on('mouseout', () => foco(z.id, false));
      const re = r.getElement();
      if (re) re.setAttribute('aria-hidden', 'true');
      rotulos[z.id] = { span: re.firstChild, w: 0, h: 0, lado: null };
    });

    // Placa con el nombre de la zona elegida
    const placa = L.marker([36.7, -4.4], {
      icon: L.divIcon({ className: 'placa-icono', html: '<span class="placa"></span>', iconSize: [0, 0], iconAnchor: [0, 0] }),
      interactive: false, keyboard: false, zIndexOffset: 3000
    });

    /* Colocación de los nombres: por orden de importancia, cada uno prueba sus lados preferidos
       y se queda en el primero que no pisa otro nombre, una gota, un control o un rótulo.
       Si no cabe, se oculta y su gota enseña el nombre al pasar el ratón. */
    // g: tamaño de las gotas (--gota en el CSS; más pequeñas en móvil). El cuerpo redondo queda 13·g px sobre la punta.
    const CAJAS = {
      r: (p, w, h, g) => [p.x + 12 * g + 3, p.y - 13 * g - h / 2],
      l: (p, w, h, g) => [p.x - 12 * g - 3 - w, p.y - 13 * g - h / 2],
      t: (p, w, h, g) => [p.x - w / 2, p.y - 34 * g - 2 - h],
      b: (p, w, h) => [p.x - w / 2, p.y + 3]
    };
    const solapa = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    // Un nombre no debe parecer de otra gota: su punto de enganche no puede quedar más cerca de otra gota,
    // ni puede quedar al lado de otra a su altura, ni centrado justo encima o debajo de otra.
    const ENGANCHE = {
      r: (p, c, g) => [c[0], p.y - 13 * g], l: (p, c, g) => [c[2], p.y - 13 * g], t: (p, c) => [p.x, c[3]], b: (p, c) => [p.x, c[1]]
    };
    const ambiguo = (c, id, lado, puntos, g) => {
      const p = puntos[id], e = ENGANCHE[lado](p, c, g);
      const propia = Math.hypot(p.x - e[0], p.y - 13 * g - e[1]) + 6;
      const cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2, w = c[2] - c[0], h = c[3] - c[1];
      const vertical = lado === 't' || lado === 'b' ? 24 : 18; // de lado, el nombre ya se lee pegado a su gota
      return D.ZONAS.some((z) => {
        if (z.id === id) return false;
        const q = puntos[z.id], qy = q.y - 13 * g;
        if (Math.hypot(q.x - e[0], qy - e[1]) < propia) return true;
        if (Math.abs(qy - cy) < h / 2 + 4 && (q.x < c[0] ? c[0] - q.x : q.x - c[2]) < 20) return true;
        if (Math.abs(q.x - cx) < w / 4 + 6 && (qy < c[1] ? c[1] - qy : qy - c[3]) < vertical) return true;
        return false;
      });
    };
    const marco = el.parentNode;
    let medidos = false;
    function medir() {
      Object.keys(rotulos).forEach((id) => { const r = rotulos[id]; r.w = r.span.offsetWidth; r.h = r.span.offsetHeight; });
      medidos = rotulos.malaga ? rotulos.malaga.w > 0 : false;
    }
    function obstaculos(ancho, alto) {
      const base = el.getBoundingClientRect(), lista = [];
      $$('.leaflet-control-zoom, .leaflet-control-attribution, .etiqueta-provincia, .placa', el)
        .concat($$(marco.classList.contains('is-cerca') ? '.mapa__leyenda' : '.rumbo, .mapa__leyenda', marco))
        .forEach((o) => {
          const r = o.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const c = [r.left - base.left - 3, r.top - base.top - 3, r.right - base.left + 3, r.bottom - base.top + 3];
          if (solapa(c, [0, 0, ancho, alto])) lista.push(c);
        });
      return lista;
    }
    function colocarRotulos() {
      const tam = map.getSize();
      if (!tam.x || !tam.y) return;
      if (!medidos) medir();
      const g = parseFloat(getComputedStyle(el).getPropertyValue('--gota')) || 1;
      const obst = obstaculos(tam.x, tam.y), puntos = {};
      D.ZONAS.forEach((z) => {
        const p = map.latLngToContainerPoint([z.lat, z.lng]);
        puntos[z.id] = p;
        const k = z.id === zona ? 1.4 * g : g; // la gota elegida crece
        obst.push([p.x - 12 * k, p.y - 33 * k, p.x + 12 * k, p.y + 1]);
      });
      const puestos = [];
      D.ROTULOS.orden.forEach((id) => {
        const r = rotulos[id];
        if (!r) return;
        let lado = '';
        if (id !== zona && r.w) {
          const lados = D.ROTULOS.lados[id] || ['r', 'l', 't', 'b'];
          for (let k = 0; k < lados.length && !lado; k++) {
            const o = CAJAS[lados[k]](puntos[id], r.w, r.h, g);
            const caja = [o[0] - 2, o[1] - 1, o[0] + r.w + 2, o[1] + r.h + 1];
            if (caja[0] < 6 || caja[1] < 6 || caja[2] > tam.x - 6 || caja[3] > tam.y - 6) continue;
            if (obst.some((b) => solapa(caja, b)) || puestos.some((b) => solapa(caja, b))) continue;
            if (ambiguo(caja, id, lados[k], puntos, g)) continue;
            lado = lados[k];
            puestos.push(caja);
          }
        }
        if (lado !== r.lado) {
          r.span.classList.remove('rotulo--r', 'rotulo--l', 'rotulo--t', 'rotulo--b');
          if (lado) r.span.classList.add('rotulo--' + lado);
          r.span.classList.toggle('rotulo--oculto', !lado);
          r.lado = lado;
        }
        // La gota enseña el nombre al pasar el ratón solo si su rótulo no se ve
        const m = marcadores[id], tip = !lado && id !== zona;
        if (tip && !m.getTooltip()) m.bindTooltip(ZONA_POR_ID[id].nombre, opcionesTip);
        else if (!tip && m.getTooltip()) m.unbindTooltip();
      });
      // «Mar Mediterráneo» cede el sitio: busca un hueco en el mar y, si no lo hay, se oculta
      const mar = etiquetaMar.getElement() && etiquetaMar.getElement().firstChild;
      if (mar) {
        const base = el.getBoundingClientRect();
        const libre = SITIOS_MAR.some((ll) => {
          etiquetaMar.setLatLng(ll);
          const rm = mar.getBoundingClientRect();
          const cm = [rm.left - base.left - 4, rm.top - base.top - 4, rm.right - base.left + 4, rm.bottom - base.top + 4];
          return !(puestos.some((b) => solapa(cm, b)) || obst.some((b) => solapa(cm, b)) || cm[0] < 0 || cm[2] > tam.x || cm[3] > tam.y);
        });
        mar.classList.toggle('is-oculta', !libre);
      }
    }
    // De cerca, los rumbos a otras provincias sobran (y taparían gotas): se apartan
    const cerca = () => marco.classList.toggle('is-cerca', map.getZoom() >= 10.5);
    map.on('zoomend', cerca);
    cerca();
    map.on('moveend resize', colocarRotulos);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { medir(); colocarRotulos(); });

    function irA(z) {
      const ll = [z.lat, z.lng];
      if (reducido()) map.setView(ll, 11, { animate: false });
      else map.flyTo(ll, 11, { duration: 1.1 });
    }

    function actualizar(volar) {
      const z = ZONA_POR_ID[zona];
      Object.keys(marcadores).forEach((id) => {
        const m = marcadores[id], activa = id === zona;
        const e = m.getElement();
        if (e) e.classList.toggle('is-activa', activa);
        m.setZIndexOffset(activa ? 2000 : 0);
      });
      if (z) {
        placa.setLatLng([z.lat, z.lng]);
        if (!map.hasLayer(placa)) placa.addTo(map);
        const e = placa.getElement();
        const s = e && e.querySelector('.placa');
        if (s) {
          e.setAttribute('aria-hidden', 'true');
          if (s.textContent !== z.nombre) {
            s.textContent = z.nombre;
            // Zona nueva elegida: el rótulo aparece cuando el mapa llega (CSS .placa.is-nueva)
            s.classList.remove('is-nueva');
            if (volar && !reducido()) { void s.offsetWidth; s.classList.add('is-nueva'); }
          }
        }
      } else if (map.hasLayer(placa)) {
        placa.remove();
      }
      colocarRotulos();
      if (volar) { if (z) irA(z); else encuadrar(true); }
    }

    function traducir() {
      const t = T().mapa;
      [['.leaflet-control-zoom-in', t.acercar], ['.leaflet-control-zoom-out', t.alejar]].forEach((par) => {
        const a = $(par[0], el);
        if (a) { a.title = par[1]; a.setAttribute('aria-label', par[1]); }
      });
      atrib.removeAttribution(atribActual);
      atribActual = t.atribucion;
      atrib.addAttribution(atribActual);
      const sm = etiquetaMar.getElement(), sp = etiquetaProv.getElement();
      if (sm) sm.firstChild.textContent = t.mar;
      if (sp) sp.firstChild.textContent = t.provincia;
      colocarRotulos(); // los rótulos fijos cambian de ancho con el idioma
    }

    // Coreografía de entrada: una sola vez, cuando el mapa se ve
    if (!reducido() && 'IntersectionObserver' in window) {
      el.classList.add('mapa--espera');
      const io = new IntersectionObserver((ents) => {
        if (!ents.some((e) => e.isIntersecting)) return;
        io.disconnect();
        el.classList.remove('mapa--espera');
        el.classList.add('mapa--entra');
        setTimeout(() => el.classList.remove('mapa--entra'), 2600);
      }, { threshold: 0.35 });
      io.observe(el);
    }

    // Móvil: aviso «usa dos dedos» si se intenta arrastrar con uno
    if (tactil) {
      const dedos = $('#mapa-dedos');
      let t;
      el.addEventListener('touchmove', (e) => {
        if (e.touches.length !== 1 || !dedos) return;
        dedos.classList.add('is-visible');
        clearTimeout(t);
        t = setTimeout(() => dedos.classList.remove('is-visible'), 1400);
      }, { passive: true });
      el.addEventListener('touchstart', (e) => {
        if (e.touches.length > 1 && dedos) dedos.classList.remove('is-visible');
      }, { passive: true });
    }

    // Si el contenedor cambia de alto (panel más largo en escritorio), Leaflet recalcula
    if ('ResizeObserver' in window) {
      let altoPrevio = el.clientHeight;
      new ResizeObserver(() => {
        if (Math.abs(el.clientHeight - altoPrevio) < 2) return;
        altoPrevio = el.clientHeight;
        map.invalidateSize({ pan: false });
      }).observe(el);
    }

    // Reencuadrar si cambia mucho el tamaño (girar el móvil, redimensionar)
    let anchoPrevio = el.clientWidth, tRes;
    window.addEventListener('resize', () => {
      clearTimeout(tRes);
      tRes = setTimeout(() => {
        if (Math.abs(el.clientWidth - anchoPrevio) < 40) return;
        anchoPrevio = el.clientWidth;
        map.invalidateSize();
        medidos = false; // el tamaño de letra cambia en móvil
        const z = ZONA_POR_ID[zona];
        if (z) map.setView([z.lat, z.lng], 11, { animate: false }); else encuadrar(false);
        colocarRotulos();
      }, 200);
    });

    // Desde la lista de zonas: ilumina la gota y, si su nombre no se ve en el mapa, abre su etiqueta
    function resaltar(id, si) {
      const m = marcadores[id];
      if (!m) return;
      foco(id, si);
      if (m.getTooltip()) { if (si) m.openTooltip(); else m.closeTooltip(); }
    }

    $('#mapa-estado').classList.add('is-oculto');
    mapa = { map: map, actualizar: actualizar, traducir: traducir, zoom: zoom, resaltar: resaltar };
    if (ZONA_POR_ID[zona]) map.setView([ZONA_POR_ID[zona].lat, ZONA_POR_ID[zona].lng], 11, { animate: false });
    actualizar(false);
  }

  /* =====================================================================
     6. CABECERA, MENÚ MÓVIL Y WHATSAPP FLOTANTE
     ===================================================================== */
  function iniciarCabecera() {
    const cab = $('#cabecera');
    if (cab) {
      const alScroll = () => cab.classList.toggle('is-scrolled', window.scrollY > 8);
      window.addEventListener('scroll', alScroll, { passive: true });
      alScroll();
    }

    const btn = $('.menu-btn'), menu = $('#menu');
    if (btn && menu && cab) {
      const abierto = () => btn.getAttribute('aria-expanded') === 'true';
      const poner = (abrir, devolverFoco) => {
        btn.setAttribute('aria-expanded', String(abrir));
        menu.classList.toggle('is-open', abrir);
        if (abrir) { const a = $('a', menu); if (a) a.focus(); }
        else if (devolverFoco) btn.focus();
      };
      btn.addEventListener('click', () => poner(!abierto()));
      menu.addEventListener('click', (e) => { if (e.target.closest('a') && abierto()) poner(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierto()) poner(false, true); });
      document.addEventListener('click', (e) => { if (abierto() && !e.target.closest('.cabecera')) poner(false); });
      cab.addEventListener('focusout', (e) => {
        if (abierto() && e.relatedTarget && !cab.contains(e.relatedTarget)) poner(false);
      });
      const mqAncho = window.matchMedia('(min-width: 1180px)');
      const alCambiar = () => { if (mqAncho.matches && abierto()) poner(false); };
      if (mqAncho.addEventListener) mqAncho.addEventListener('change', alCambiar);
    }

    $$('.idioma__btn').forEach((b) => b.addEventListener('click', () => {
      const l = b.getAttribute('data-lang');
      if (l !== idioma) cambiarIdioma(l, true);
    }));

    // Botón flotante (escritorio): aparece al dejar atrás la portada y se aparta en Contacto
    const flot = $('.wa-flotante'), hero = $('#inicio'), contacto = $('#contacto');
    if (flot && hero) {
      if (!('IntersectionObserver' in window)) { flot.classList.add('is-visible'); return; }
      const visto = { hero: true, contacto: false };
      const pintar = () => flot.classList.toggle('is-visible', !visto.hero && !visto.contacto);
      new IntersectionObserver((ents) => { visto.hero = ents[ents.length - 1].isIntersecting; pintar(); }, { rootMargin: '-160px 0px 0px 0px' }).observe(hero);
      if (contacto) new IntersectionObserver((ents) => { visto.contacto = ents[ents.length - 1].isIntersecting; pintar(); }, { threshold: 0.15 }).observe(contacto);
    }
  }

  /* =====================================================================
     7. ¿QUIÉN ERES? (pestañas ARIA, activación automática)
     ===================================================================== */
  let activarPestana = null;
  let pestanaTocada = false;
  let bordesPestanas = () => {};

  function iniciarPestanas() {
    $$('[data-tabs]').forEach((caja) => {
      const tabs = $$('[role="tab"]', caja);
      const lista = $('[role="tablist"]', caja);
      // En el móvil las pestañas se deslizan: el borde que tiene más pestañas detrás se difumina (CSS)
      if (lista) {
        bordesPestanas = () => {
          const resto = lista.scrollWidth - lista.clientWidth;
          lista.classList.toggle('is-desborda', resto > 2);
          lista.classList.toggle('is-inicio', lista.scrollLeft <= 2);
          lista.classList.toggle('is-final', lista.scrollLeft >= resto - 2);
        };
        lista.addEventListener('scroll', bordesPestanas, { passive: true });
        window.addEventListener('resize', bordesPestanas);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(bordesPestanas);
        bordesPestanas();
      }
      const activar = (tab, foco) => {
        tabs.forEach((t) => {
          const sel = t === tab;
          t.setAttribute('aria-selected', String(sel));
          t.tabIndex = sel ? 0 : -1;
          const panel = document.getElementById(t.getAttribute('aria-controls'));
          if (panel) panel.hidden = !sel;
        });
        if (foco) tab.focus();
        if (lista && lista.scrollWidth > lista.clientWidth) {
          const r = tab.getBoundingClientRect(), rl = lista.getBoundingClientRect();
          if (r.left < rl.left || r.right > rl.right) lista.scrollBy({ left: r.left - rl.left - 20, behavior: reducido() ? 'auto' : 'smooth' });
        }
      };
      tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => { pestanaTocada = true; activar(tab, false); });
        tab.addEventListener('keydown', (e) => {
          let n = null;
          if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
          else if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
          else if (e.key === 'Home') n = 0;
          else if (e.key === 'End') n = tabs.length - 1;
          if (n === null) return;
          e.preventDefault();
          pestanaTocada = true;
          activar(tabs[n], true);
        });
      });
      activarPestana = activar;
    });
  }
  // En inglés, la ruta que se abre primero es la del residente extranjero
  function pestanaSegunIdioma() {
    if (pestanaTocada || !activarPestana) return;
    const tab = document.getElementById(idioma === 'en' ? 'tab-extranjero' : 'tab-particular');
    if (tab && tab.getAttribute('aria-selected') !== 'true') activarPestana(tab, false);
  }

  /* =====================================================================
     8. ANTES Y DESPUÉS (comparador accesible: role="slider")
     ===================================================================== */
  let comparador = null;
  const fotoUnsplash = (id, w, h) => 'https://images.unsplash.com/photo-' + id + '?w=' + w + '&h=' + h + '&q=80&auto=format&fit=crop';

  function iniciarComparador() {
    const comp = $('#comparador');
    if (!comp) return;
    const tirador = $('.comparador__tirador', comp);
    let pos = 50, par = 'bano', arrastre = null;

    const poner = (p) => {
      pos = Math.max(0, Math.min(100, p));
      comp.style.setProperty('--pos', pos + '%');
      const a = Math.round(pos);
      tirador.setAttribute('aria-valuenow', String(a));
      tirador.setAttribute('aria-valuetext', rellenar(T().comparador.valor, { a: a, d: 100 - a }));
    };
    const desdeX = (x) => {
      const r = comp.getBoundingClientRect();
      if (r.width) poner(((x - r.left) / r.width) * 100);
    };

    comp.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      arrastre = { id: e.pointerId, x: e.clientX, movido: false, tipo: e.pointerType };
      try { comp.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
      if (e.pointerType === 'mouse') { e.preventDefault(); desdeX(e.clientX); tirador.focus({ preventScroll: true }); }
    });
    comp.addEventListener('pointermove', (e) => {
      if (!arrastre || arrastre.id !== e.pointerId) return;
      if (Math.abs(e.clientX - arrastre.x) > 3) arrastre.movido = true;
      if (arrastre.tipo === 'mouse' || arrastre.movido) desdeX(e.clientX);
    });
    comp.addEventListener('pointerup', (e) => {
      if (arrastre && arrastre.tipo !== 'mouse' && !arrastre.movido) desdeX(e.clientX); // tocar = saltar ahí
      arrastre = null;
    });
    comp.addEventListener('pointercancel', () => { arrastre = null; });

    tirador.addEventListener('keydown', (e) => {
      const pasos = { ArrowLeft: -2, ArrowDown: -2, ArrowRight: 2, ArrowUp: 2, PageDown: -10, PageUp: 10 };
      if (Object.prototype.hasOwnProperty.call(pasos, e.key)) poner(pos + pasos[e.key]);
      else if (e.key === 'Home') poner(0);
      else if (e.key === 'End') poner(100);
      else return;
      e.preventDefault();
    });

    const pintarPar = () => {
      const datos = D.PARES[par];
      const alts = enIngles() && EN.pares && EN.pares[par] ? EN.pares[par] : { antes: datos.antes.alt, despues: datos.despues.alt };
      [['#ayd-antes', datos.antes, alts.antes], ['#ayd-despues', datos.despues, alts.despues]].forEach((x) => {
        const img = $(x[0]);
        if (!img) return;
        if ((img.currentSrc || img.src).indexOf(x[1].id) === -1) {
          img.srcset = fotoUnsplash(x[1].id, 700, 467) + ' 700w, ' + fotoUnsplash(x[1].id, 1200, 800) + ' 1200w';
          img.src = fotoUnsplash(x[1].id, 1200, 800);
        }
        img.alt = x[2];
      });
    };

    $$('[data-par]').forEach((b) => b.addEventListener('click', () => {
      par = b.getAttribute('data-par');
      $$('[data-par]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      pintarPar();
      poner(50);
    }));

    comparador = { traducir: () => { pintarPar(); poner(pos); } };
    comparador.traducir();
  }

  /* =====================================================================
     9. HORARIO EN DIRECTO (hora de Madrid)
     ===================================================================== */
  function horaMadrid() {
    try {
      const partes = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
      const dia = partes.find((p) => p.type === 'weekday').value;
      const h = parseInt(partes.find((p) => p.type === 'hour').value, 10);
      return { dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(dia), h: h % 24 };
    } catch (e) {
      const d = new Date();
      return { dia: d.getDay(), h: d.getHours() };
    }
  }
  function estadoHorario() {
    const el = $('#estado-horario');
    if (!el) return;
    const ahora = horaMadrid();
    const abierto = ahora.dia >= 1 && ahora.dia <= 6 && ahora.h >= 8 && ahora.h < 18;
    let clave = 'abierto';
    if (!abierto) clave = ahora.dia === 0 || (ahora.dia === 6 && ahora.h >= 18) ? 'lunes' : ahora.h < 8 ? 'hoy' : 'manana';
    el.classList.toggle('is-cerrado', !abierto);
    const use = $('use', el);
    if (use) use.setAttribute('href', abierto ? '#i-sol' : '#i-luna');
    const span = $('span', el);
    if (span) span.textContent = T().horario[clave];
  }

  /* =====================================================================
     10. FORMULARIOS → WhatsApp o email (sin servidor)
     Validación al salir del campo; el error se borra en cuanto se corrige.
     ===================================================================== */
  const cifras = (v) => v.replace(/\D/g, '').length;
  const REGLAS = {
    'ct-nombre': (v) => (v.trim().length < 2 ? 'nombre' : ''),
    'ct-tel': (v) => (v.trim() && cifras(v) < 9 ? 'telefonoMal' : ''),
    'ct-zona': (v) => (v ? '' : 'zonaSelect'),
    'ct-tipo': (v) => (v ? '' : 'tipo'),
    'tj-nombre': (v) => (v.trim().length < 2 ? 'nombre' : ''),
    'tj-tel': (v) => (!v.trim() ? 'telefono' : cifras(v) < 9 ? 'telefonoMal' : ''),
    'tj-oficio': (v) => (v ? '' : 'oficio'),
    'tj-exp': (v) => (v ? '' : 'experiencia'),
    'tj-zona': (v) => (v.trim().length < 2 ? 'zonaTexto' : '')
  };

  function validarCampo(el) {
    const regla = REGLAS[el.id];
    if (!regla) return true;
    const clave = regla(el.value);
    const campo = el.closest('.campo');
    const err = document.getElementById(el.id + '-err');
    if (campo) campo.classList.toggle('is-error', !!clave);
    if (clave) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    if (err) {
      err.textContent = clave ? T().form.err[clave] : '';
      if (clave) err.setAttribute('data-clave', clave); else err.removeAttribute('data-clave');
    }
    return !clave;
  }

  function avisoForm(form, clave, esError) {
    const ok = $('.form__ok', form);
    if (!ok) return;
    ok.textContent = clave ? T().form[clave] : '';
    if (clave) ok.setAttribute('data-clave', clave); else ok.removeAttribute('data-clave');
    ok.classList.toggle('is-aviso', !!esError);
  }

  function retraducirAvisos() {
    $$('.campo__error[data-clave]').forEach((e) => { e.textContent = T().form.err[e.getAttribute('data-clave')]; });
    $$('.form__ok[data-clave]').forEach((e) => { e.textContent = T().form[e.getAttribute('data-clave')]; });
  }

  const textoOpcion = (sel) => {
    const o = sel && sel.options[sel.selectedIndex];
    return o ? o.textContent.trim() : '';
  };
  const valor = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };

  function componerContacto(form) {
    const t = T().form.contacto;
    const zonaTxt = textoOpcion($('#ct-zona')), tipoTxt = textoOpcion($('#ct-tipo'));
    const guia = $('input[name="guia"]:checked', form);
    const lineas = [rellenar(t.saludo, { nombre: valor('ct-nombre') }), '',
      rellenar(t.zona, { v: zonaTxt }), rellenar(t.tipo, { v: tipoTxt })];
    if (valor('ct-msg')) lineas.push(rellenar(t.detalles, { v: valor('ct-msg') }));
    if (valor('ct-tel')) lineas.push(rellenar(t.tel, { v: valor('ct-tel') }));
    if (guia && guia.value === 'piscina') lineas.push('', t.guiaPiscina);
    else if (guia && guia.value === 'casa') lineas.push('', t.guiaCasa);
    return { texto: lineas.join('\n'), asunto: rellenar(t.asunto, { tipo: tipoTxt, zona: zonaTxt }) };
  }
  function componerTrabaja() {
    const t = T().form.trabaja;
    const oficio = textoOpcion($('#tj-oficio'));
    const lineas = [rellenar(t.saludo, { nombre: valor('tj-nombre') }), '',
      rellenar(t.oficio, { v: oficio }),
      rellenar(t.experiencia, { v: textoOpcion($('#tj-exp')) }),
      rellenar(t.zona, { v: valor('tj-zona') }),
      rellenar(t.tel, { v: valor('tj-tel') })];
    if (valor('tj-msg')) lineas.push(rellenar(t.mensaje, { v: valor('tj-msg') }));
    return { texto: lineas.join('\n'), asunto: rellenar(t.asunto, { v: oficio }) };
  }

  function abrirWhatsApp(texto) {
    const url = urlWa(texto);
    const w = window.open(url, '_blank');
    if (w) { try { w.opener = null; } catch (e) { /* nada */ } }
    else window.location.href = url;
  }
  function abrirCorreo(asunto, texto) {
    const a = document.createElement('a');
    a.href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(asunto) + '&body=' + encodeURIComponent(texto);
    a.hidden = true;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function iniciarFormulario(form, componer) {
    if (!form) return;
    let canal = 'wa';
    $$('[data-canal]', form).forEach((b) => b.addEventListener('click', () => { canal = b.getAttribute('data-canal'); }));
    form.addEventListener('input', (e) => {
      const el = e.target;
      if (!REGLAS[el.id]) return;
      el.setAttribute('data-tocado', '');
      if (el.closest('.campo').classList.contains('is-error')) validarCampo(el);
    });
    form.addEventListener('change', (e) => {
      const el = e.target;
      if (!REGLAS[el.id]) return;
      el.setAttribute('data-tocado', '');
      if (el.tagName === 'SELECT' || el.closest('.campo').classList.contains('is-error')) validarCampo(el);
    });
    form.addEventListener('focusout', (e) => {
      const el = e.target;
      if (REGLAS[el.id] && el.hasAttribute('data-tocado')) validarCampo(el);
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const via = (e.submitter && e.submitter.getAttribute('data-canal')) || canal;
      const campos = Object.keys(REGLAS).map((id) => document.getElementById(id)).filter((el) => el && form.contains(el));
      const malos = campos.filter((el) => !validarCampo(el));
      if (malos.length) {
        avisoForm(form, 'revisa', true);
        malos[0].focus();
        return;
      }
      const m = componer(form);
      if (via === 'email') { abrirCorreo(m.asunto, m.texto); avisoForm(form, 'okMail'); }
      else { abrirWhatsApp(m.texto); avisoForm(form, 'okWa'); }
    });
  }

  /* =====================================================================
     11. PREGUNTAS: solo una abierta (respaldo para navegadores sin <details name>)
     ===================================================================== */
  function iniciarPreguntas() {
    const todos = $$('details[name="faq"]');
    todos.forEach((d) => d.addEventListener('toggle', () => {
      if (d.open) todos.forEach((o) => { if (o !== d && o.open) o.open = false; });
    }));
  }

  /* =====================================================================
     ARRANQUE
     ===================================================================== */
  function iniciar() {
    if (!EN) { const bloque = $('.idioma'); if (bloque) bloque.remove(); }
    guardarOriginales();

    let guardado = null;
    try { guardado = localStorage.getItem(CLAVE_IDIOMA); } catch (e) { /* modo privado */ }
    idioma = guardado === 'en' && EN ? 'en' : 'es';

    iniciarPestanas();
    iniciarComparador();
    if (idioma === 'en') traducirPagina();
    pestanaSegunIdioma();
    bordesPestanas();
    pintarPrecios();

    // ?zona=marbella preselecciona la zona (útil para anuncios locales)
    let zonaUrl = '';
    try { zonaUrl = new URLSearchParams(window.location.search).get('zona') || ''; } catch (e) { /* nada */ }
    setZona(zonaUrl, null);

    iniciarZonas();
    iniciarCabecera();
    iniciarFormulario($('#form-contacto'), componerContacto);
    iniciarFormulario($('#form-trabaja'), componerTrabaja);
    iniciarPreguntas();
    estadoHorario();
    setInterval(estadoHorario, 60000);
    iniciarMapaPerezoso();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
