/* Aquareforma — Propuesta 3 "Del plano a tu casa"
   Script clásico (funciona con doble clic, file://, y por servidor).
   La maqueta 3D está en js/maqueta.js (three.js y el núcleo 3D por ../assets/3d/importmap.js) y lee
   window.AQF.stage y AQF.ficha.
   Capturas deterministas: ?etapa=0..1 (o ?modo=plano|terminado) fija la fase y lleva el scroll a su
   sitio; ?ficha=<id> abre esa ficha al cargar. */
(function () {
  'use strict';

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
    // Rangos de referencia del brief para mostrar sin simulador (mismo origen que la tabla)
    referencias: { bano: [4500, 9000], cocina: [6000, 15000] }
  };
  const NOTA_PRECIO = 'Orientativo, IVA no incluido. El precio final, gratis y por escrito tras la visita.';
  const TEL_WA = '34698930488';
  const EMAIL = 'dwvg2025@hotmail.com';

  // ---------- Utilidades ----------
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const NF = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
  const NF1 = new Intl.NumberFormat('es-ES', { useGrouping: 'always', maximumFractionDigits: 1 });
  const NF2 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const NFm = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }); // medidas tecleadas: 8,3 m · 1,65 m
  const r100 = (n) => Math.round(n / 100) * 100;
  const NB = '\u00a0'; // espacio de no separación entre cifra y unidad: "5.800 €"
  const eur = (n) => NF.format(n) + NB + '€';
  const rango = (a, b) => NF.format(a) + '–' + NF.format(b) + NB + '€';
  const waURL = (msg) => 'https://wa.me/' + TEL_WA + '?text=' + encodeURIComponent(msg);
  const mailURL = (asunto, cuerpo) => 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(asunto) + '&body=' + encodeURIComponent(cuerpo);
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function textoPrecio(key) {
    const P = PRECIOS;
    if (key.indexOf('ref.') === 0) {
      const k = key.slice(4);
      if (k === 'piscina') { const a = 8 * 4; return rango(r100(a * P.piscina.porM2Lamina[0]), r100(a * P.piscina.porM2Lamina[1])); }
      return rango(P.referencias[k][0], P.referencias[k][1]);
    }
    if (key.indexOf('extra.') === 0) { const e = P.piscina.extras[key.slice(6)]; return rango(e[0], e[1]); }
    if (key === 'prof') return '+' + Math.round(P.piscina.profundidadMas16 * 100) + NB + '% sobre el total';
    if (key === 'desbordante') return '+' + Math.round((P.piscina.factorTipo.desbordante - 1) * 100) + NB + '%';
    const it = P[key];
    if (!it) return '';
    if (it.porM2) return NF.format(it.porM2[0]) + '–' + NF.format(it.porM2[1]) + NB + '€/m²';
    if (it.fijo) return rango(it.fijo[0], it.fijo[1]);
    if (it.desde) return 'desde ' + eur(it.desde);
    return '';
  }

  // ---------- Datos ----------
  const ZONAS = [
    { n: 'Málaga capital', lat: 36.7213, lng: -4.4214, dx: 0, dy: -14, a: 'middle', cap: true },
    { n: 'Torremolinos', lat: 36.6218, lng: -4.4997, dx: 12, dy: 2, a: 'start' },
    { n: 'Benalmádena', lat: 36.5988, lng: -4.5167, dx: 12, dy: 12, a: 'start' },
    { n: 'Fuengirola', lat: 36.5397, lng: -4.6247, dx: 12, dy: 12, a: 'start' },
    { n: 'Mijas', lat: 36.5960, lng: -4.6373, dx: -12, dy: 6, a: 'end' },
    { n: 'Marbella', lat: 36.5101, lng: -4.8825, dx: 0, dy: 22, a: 'middle' },
    { n: 'Estepona', lat: 36.4276, lng: -5.1463, dx: 12, dy: 5, a: 'start' },
    { n: 'Manilva', lat: 36.3765, lng: -5.2502, dx: 12, dy: 5, a: 'start' },
    { n: 'Benahavís', lat: 36.5233, lng: -5.0457, dx: 0, dy: -13, a: 'middle' },
    { n: 'Rincón de la Victoria', lat: 36.7177, lng: -4.2753, dx: 6, dy: 26, a: 'start' },
    { n: 'Vélez-Málaga', lat: 36.7808, lng: -4.1003, dx: 0, dy: -13, a: 'middle' },
    { n: 'Torre del Mar', lat: 36.7417, lng: -4.0919, dx: 2, dy: 21, a: 'middle' },
    { n: 'Nerja', lat: 36.7581, lng: -3.8743, dx: 12, dy: 5, a: 'start' },
    { n: 'Alhaurín de la Torre', lat: 36.6635, lng: -4.5617, dx: 12, dy: 4, a: 'start' },
    { n: 'Alhaurín el Grande', lat: 36.6412, lng: -4.6870, dx: -12, dy: 8, a: 'end' },
    { n: 'Coín', lat: 36.6595, lng: -4.7564, dx: 0, dy: -12, a: 'middle' },
    { n: 'Cártama', lat: 36.7111, lng: -4.6311, dx: -10, dy: -9, a: 'end' },
    { n: 'Álora', lat: 36.8236, lng: -4.7029, dx: 12, dy: 4, a: 'start' },
    { n: 'Antequera', lat: 37.0194, lng: -4.5612, dx: 12, dy: 4, a: 'start' }
  ];
  const ZONAS_EXTRA = ['Otra zona de la provincia de Málaga', 'Provincia cercana'];

  const FICHAS = {
    cocina: {
      titulo: 'Cocina',
      res: 'Distribución, instalaciones y acabados nuevos. Te ayudamos a aprovechar cada centímetro y lo dejamos todo listo para cocinar.',
      incluye: ['Demolición y retirada de escombros', 'Fontanería y desagües nuevos', 'Puntos de luz y enchufes para electrodomésticos', 'Alicatado o revestimiento de paredes', 'Solado', 'Montaje de muebles y encimera', 'Pintura y limpieza final'],
      oficio: [['Alicatado', 'revestir las paredes con azulejo o cerámica'], ['Solado', 'colocar el suelo'], ['Replanteo', 'marcar en obra las medidas del plano antes de empezar']],
      plazo: 'Según tamaño y complejidad',
      precios: [['Reforma de cocina', 'ref.cocina']],
      calc: 'cocina', calcTxt: 'Calcular mi cocina'
    },
    bano: {
      titulo: 'Baño',
      res: 'El baño completo, o solo cambiar la bañera por un plato de ducha. También baños adaptados para mayores: accesos sin escalón y asideros.',
      incluye: ['Demolición del baño antiguo', 'Fontanería y desagües', 'Impermeabilización de la zona de ducha', 'Alicatado y solado', 'Plato de ducha a ras de suelo, mampara y grifería', 'Sanitarios y mueble de lavabo', 'Asideros y accesos sin escalón si se necesitan'],
      oficio: [['Impermeabilización', 'la capa que impide que el agua pase al forjado o al vecino'], ['Alicatado', 'revestir las paredes con azulejo'], ['Plato extraplano', 'plato de ducha a ras de suelo, sin escalón']],
      plazo: '1–2 semanas',
      precios: [['Baño completo', 'ref.bano'], ['Bañera por plato de ducha', 'ducha']],
      calc: 'bano', calcTxt: 'Calcular mi baño'
    },
    suelos: {
      titulo: 'Suelos',
      res: 'Un suelo dura lo que dura su base. Primero nivelamos bien; después colocamos porcelánico, tarima o parquet.',
      incluye: ['Levantado del suelo antiguo si hace falta', 'Recrecido y nivelación con mortero', 'Colocación de porcelánico, tarima o parquet', 'Rodapiés y remates en puertas', 'Limpieza final'],
      oficio: [['Solera', 'losa de hormigón que hace de base del suelo'], ['Nivelación', 'dejar la base plana y a la altura correcta'], ['Solado', 'colocar el suelo']],
      plazo: 'Según tamaño y complejidad',
      precios: [['Porcelánico (material y colocación)', 'porcelanico'], ['Tarima o parquet instalado', 'tarima']],
      calc: 'porcelanico', calcTxt: 'Calcular mi suelo'
    },
    fachada: {
      titulo: 'Fachada',
      res: 'Grietas, humedades, revocos que se caen o pintura gastada. La fachada protege toda la casa: se arregla desde el origen.',
      incluye: ['Reparación de grietas y humedades', 'Enfoscados y revocos', 'Impermeabilización de muros', 'Pintura exterior', 'Arreglos de fachada y cerramientos'],
      oficio: [['Enfoscado', 'capa de mortero que regulariza la pared'], ['Revoco', 'capa de acabado exterior sobre el enfoscado'], ['Impermeabilización', 'la capa que impide el paso del agua']],
      plazo: 'Según tamaño y complejidad',
      precios: [],
      sinPrecio: 'Depende de la superficie, del estado y de los andamios. Te lo damos por escrito tras la visita.'
    },
    terraza: {
      titulo: 'Terraza y cubierta',
      res: 'Si entra agua por la terraza, hay que ir al origen: revisar pendientes y sumideros e impermeabilizar bien, no tapar.',
      incluye: ['Revisión de pendientes y desagües', 'Retirada del pavimento si hace falta', 'Impermeabilización con lámina', 'Protección y solado nuevo', 'Remates en petos y sumideros'],
      oficio: [['Lámina', 'membrana impermeable que se coloca bajo el suelo'], ['Pendiente', 'la inclinación que lleva el agua hasta el sumidero'], ['Peto', 'el murete que rodea la terraza']],
      plazo: 'Según tamaño y complejidad',
      precios: [['Impermeabilización de terraza o cubierta', 'impermeab']],
      calc: 'impermeab', calcTxt: 'Calcular mi terraza'
    },
    instalaciones: {
      titulo: 'Instalaciones',
      res: 'Fontanería, electricidad y climatización con fontaneros, electricistas y técnicos de climatización colaboradores, coordinados por nosotros.',
      incluye: ['Agua y desagües', 'Termos', 'Cuadros eléctricos y cableado', 'Puntos de luz y enchufes', 'Aire acondicionado split'],
      oficio: [['Cuadro eléctrico', 'donde están las protecciones de la casa'], ['Termo', 'acumulador de agua caliente'], ['Split', 'equipo de aire acondicionado de pared']],
      plazo: 'Según tamaño y complejidad',
      precios: [['Aire acondicionado split instalado', 'clima']],
      sinPrecio: 'Fontanería y electricidad: por escrito tras la visita.',
      calc: 'clima', calcTxt: 'Calcular el aire acondicionado'
    },
    pladur: {
      titulo: 'Pladur y pintura',
      res: 'Tabiques y trasdosados de pladur, falsos techos para esconder instalaciones o bajar la altura, y pintura interior y exterior.',
      incluye: ['Estructura metálica y placa de pladur', 'Tratamiento de juntas', 'Falsos techos', 'Pintura de paredes y techos', 'Pintura exterior'],
      oficio: [['Trasdosado', 'forrar un muro por dentro para aislar o pasar instalaciones'], ['Falso techo', 'techo colgado por debajo del forjado'], ['Juntas', 'las uniones entre placas, que se tapan con cinta y pasta']],
      plazo: 'Según tamaño y complejidad',
      precios: [['Tabique o trasdosado', 'pladur'], ['Falso techo', 'techo'], ['Pintura interior', 'pintura']],
      calc: 'pladur', calcTxt: 'Calcular mi pladur'
    },
    piscina: {
      titulo: 'Piscina',
      res: 'Piscinas de hormigón proyectado (gunitado): clásicas, desbordantes, con cascada o con playa. Y su mantenimiento y reparación.',
      incluye: ['Replanteo y excavación', 'Ferralla', 'Hormigón proyectado', 'Impermeabilización', 'Gresite', 'Coronación', 'Depuración'],
      oficio: [['Vaso', 'el cuerpo de la piscina que contiene el agua'], ['Ferralla', 'la armadura de acero del vaso'], ['Gunitado', 'hormigón proyectado a presión sobre la ferralla'], ['Coronación', 'el borde de piedra que remata la piscina']],
      plazo: 'Unas 6 semanas, según tamaño y complejidad',
      precios: [['Piscina de 8 × 4 m', 'ref.piscina'], ['Renovación de gresite', 'gresite'], ['Fugas', 'fugas'], ['Puesta a punto', 'puestaPunto']],
      calc: 'piscina', calcTxt: 'Calcular mi piscina'
    },
    jardin: {
      titulo: 'Jardín',
      res: 'El exterior también es casa: césped artificial, riego y jardinería para usarlo todo el año, sin barro y con poco mantenimiento.',
      incluye: ['Preparación y nivelación del terreno', 'Césped artificial', 'Jardinería y riego', 'Solado exterior', 'Cerramientos y barandillas'],
      oficio: [['Nivelación', 'dejar el terreno plano y compactado'], ['Base', 'la capa sobre la que se coloca el césped artificial']],
      plazo: 'Según tamaño y complejidad',
      precios: [['Césped artificial instalado', 'cesped']],
      calc: 'cesped', calcTxt: 'Calcular mi jardín'
    }
  };
  const ORDEN_FICHAS = ['cocina', 'bano', 'suelos', 'fachada', 'terraza', 'instalaciones', 'pladur', 'piscina', 'jardin'];

  // Comparador: parejas antes/después (FOTOS DE EJEMPLO: sustituir por parejas reales de Diego)
  const unsplash = (id, w, h) => 'https://images.unsplash.com/' + id + '?w=' + w + '&h=' + h + '&q=80&auto=format&fit=crop';
  const PARES = {
    bano: {
      antes: 'photo-1630840450974-7c7ddad8bdfe', antesAlt: 'Antes: baño antiguo con azulejos azules',
      despues: 'photo-1771372012124-f7696f374a5a', despuesAlt: 'Después: baño reformado con bañera exenta, doble lavabo y ducha',
      pie: 'Reforma de baño completo: demolición, fontanería nueva, impermeabilización de la zona de ducha, alicatado y solado porcelánico. Plazo de referencia: 1–2 semanas.'
    },
    cocina: {
      antes: 'photo-1699615823047-700ca5e2bab4', antesAlt: 'Antes: cocina antigua con muebles de madera',
      despues: 'photo-1628745277866-0c4468030a81', despuesAlt: 'Después: cocina blanca sin tiradores con encimera clara',
      pie: 'Reforma de cocina: nueva distribución, instalaciones, alicatado, solado, muebles y encimera. Plazo según tamaño y complejidad.'
    },
    estancia: {
      antes: 'photo-1634586648651-f1fb9ec10d90', antesAlt: 'Antes: habitación desmantelada con puntales y escombros',
      despues: 'photo-1630699144867-37acec97df5a', despuesAlt: 'Después: estancia recién reformada con suelo nuevo',
      pie: 'Reforma integral de una estancia: demolición, nivelación, suelo nuevo, pladur y pintura. Plazo según tamaño y complejidad.'
    }
  };

  // Simulador: tipos de trabajo y medidas
  const SIM = {
    bano: { med: 'm2', min: 2, max: 15, def: 5, hint: 'Suelo del baño. Si no lo sabes, pon una cifra aproximada: lo medimos en la visita.' },
    ducha: { med: 'fijo' },
    cocina: { med: 'm2', min: 4, max: 30, def: 10, hint: 'Suelo de la cocina. Si no lo sabes, pon una cifra aproximada.' },
    integral: { med: 'm2', min: 30, max: 300, def: 90, hint: 'Superficie útil de la vivienda.' },
    pintura: { med: 'm2', min: 20, max: 600, def: 150, hint: 'Suma paredes y techos. Si no lo sabes, pon una cifra aproximada: lo medimos en la visita.' },
    pladur: { med: 'm2', min: 4, max: 150, def: 20, hint: 'Superficie del tabique o del trasdosado: largo por alto.' },
    techo: { med: 'm2', min: 4, max: 150, def: 25, hint: 'Superficie del techo.' },
    porcelanico: { med: 'm2', min: 5, max: 300, def: 60, hint: 'Superficie de suelo.' },
    tarima: { med: 'm2', min: 5, max: 300, def: 50, hint: 'Superficie de suelo.' },
    impermeab: { med: 'm2', min: 5, max: 400, def: 40, hint: 'Superficie de la terraza o de la cubierta.' },
    cesped: { med: 'm2', min: 5, max: 500, def: 60, hint: 'Superficie de jardín.' },
    clima: { med: 'uds' },
    piscina: { med: 'piscina' },
    gresite: { med: 'm2', min: 10, max: 150, def: 70, hint: 'Suelo y paredes del vaso. Una piscina de 8 × 4 m tiene unos 70 m² de vaso.' }
  };
  const NOMBRE_EXTRA = { cascada: 'Cascada', playa: 'Playa o solárium', led: 'Iluminación LED', escalera: 'Escalera de obra', bombaCalor: 'Bomba de calor' };
  const NOMBRE_CALIDAD = { basica: 'básica', media: 'media', alta: 'alta' };

  /* Fases de la obra: UNA sola tabla para el texto del HUD (#fase-txt), el conmutador Plano/Terminado
     (aria-pressed y .is-terminado), los puntos de la maqueta (.is-on), el cielo (--sky), los tramos del scroll
     y la coreografía 3D (js/maqueta.js la lee de AQF.FASES). t: dónde empieza cada fase en el recorrido de la
     maqueta (0 plano, 1 casa terminada); cada una dura hasta la siguiente. paso: la tarjeta de la página que
     la acompaña (1 plano, 2 obra, 3 final). Solo el orden de los trabajos: ni días ni semanas. glosa: términos
     del «Así lo llamamos en obra» de las fichas que explican la fase (la línea de la tarjeta 2 los copia de ahí). */
  const FASES = [
    { id: 'plano', t: 0, paso: 1, hud: 'Fase: plano' },
    { id: 'replanteo', t: 0.035, paso: 1, hud: 'Fase: replanteo', glosa: ['Replanteo'] },
    { id: 'excavacion', t: 0.1, paso: 2, hud: 'Fase: excavación', glosa: ['Vaso'] },
    { id: 'ferralla', t: 0.165, paso: 2, hud: 'Fase: ferralla', glosa: ['Ferralla'] },
    { id: 'gunitado', t: 0.235, paso: 2, hud: 'Fase: gunitado', glosa: ['Gunitado'] },
    { id: 'estructura', t: 0.3, paso: 2, hud: 'Fase: pilares y forjados' },
    { id: 'cerramientos', t: 0.41, paso: 2, hud: 'Fase: cerramientos' },
    { id: 'revoco', t: 0.52, paso: 2, hud: 'Fase: enfoscado y revoco', terminado: true, glosa: ['Enfoscado', 'Revoco'] },
    { id: 'carpinteria', t: 0.6, paso: 2, hud: 'Fase: carpintería' },
    { id: 'exteriores', t: 0.66, paso: 2, hud: 'Fase: solado y jardín', cielo: true, glosa: ['Solado', 'Coronación'] },
    { id: 'llenado', t: 0.78, paso: 3, hud: 'Fase: llenado de la piscina' },
    { id: 'terminado', t: 0.9, paso: 3, hud: 'Fase: terminado', puntos: true }
  ];
  FASES.forEach((f, i) => { f.hasta = i + 1 < FASES.length ? FASES[i + 1].t : 1; Object.freeze(f); });
  const primeraFase = (k) => FASES.find(k);
  const T_TERMINADO = primeraFase((f) => f.terminado).t;   // desde aquí, «Terminado» queda pulsado
  const T_PUNTOS = primeraFase((f) => f.puntos).t;         // desde aquí, los puntos de la maqueta
  const CIELO = [primeraFase((f) => f.cielo).t, primeraFase((f) => f.puntos).t];   // el plano se convierte en cielo
  const tPaso = (n) => primeraFase((f) => f.paso === n).t;
  const faseDe = (t) => { let r = FASES[0]; for (const f of FASES) if (t >= f.t) r = f; return r; };

  // Estado compartido con la maqueta 3D
  const AQF = window.AQF = { stage: { t: 0, p: 0, estatico: false }, ficha: null, PRECIOS: PRECIOS, textoPrecio: textoPrecio,
    FASES: Object.freeze(FASES), fase: faseDe, cielo: (t) => smooth(CIELO[0], CIELO[1], t), T_PUNTOS: T_PUNTOS };
  // Parámetros para capturas deterministas (no cambian nada sin ellos)
  const BUSCA = new URLSearchParams(location.search);
  const ETAPA_URL = (function () {
    const e = parseFloat(BUSCA.get('etapa'));
    if (Number.isFinite(e)) return Math.min(1, Math.max(0, e));
    const m = BUSCA.get('modo');
    return m === 'plano' ? 0 : m === 'terminado' ? 1 : null;
  })();
  const MODO_TERMINADO_URL = BUSCA.get('modo') === 'terminado' && !Number.isFinite(parseFloat(BUSCA.get('etapa')));
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail: detail }));

  /* =========================================================
     Precios en la página (todos salen de PRECIOS)
     ========================================================= */
  function pintarPrecios() {
    $$('[data-precio]').forEach((el) => {
      const txt = textoPrecio(el.getAttribute('data-precio'));
      if (!txt) return;
      el.textContent = (el.getAttribute('data-prefijo') || '') + txt;
    });
  }

  /* =========================================================
     Zonas en los desplegables
     ========================================================= */
  function rellenarZonas() {
    $$('select[data-zonas]').forEach((sel) => {
      ZONAS.map((z) => z.n).concat(ZONAS_EXTRA).forEach((n) => {
        const o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o);
      });
    });
  }

  /* =========================================================
     Menú móvil
     ========================================================= */
  function initMenu() {
    const btn = $('.menu-btn'), menu = $('#menu');
    if (!btn || !menu) return;
    const html = document.documentElement;
    // Ciclo de foco en orden del documento: botón (en la cabecera) y después los enlaces del menú
    const ciclo = () => [btn].concat($$('a[href], button:not([disabled])', menu));
    // Lo que queda tapado por el menú no debe recibir foco ni leerse
    const fondo = () => $$('main, footer, .barra-movil');
    function abrir() {
      menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
      html.style.overflow = 'hidden'; html.classList.add('menu-abierto');
      fondo().forEach((n) => { n.inert = true; });
      const first = $('a', menu); if (first) first.focus();
    }
    function cerrar(volver) {
      menu.hidden = true; btn.setAttribute('aria-expanded', 'false');
      html.style.overflow = ''; html.classList.remove('menu-abierto');
      fondo().forEach((n) => { n.inert = false; });
      if (volver) btn.focus();
    }
    btn.addEventListener('click', () => (menu.hidden ? abrir() : cerrar(true)));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) cerrar(false); });
    const hdr = $('.hdr');
    if (hdr) hdr.addEventListener('click', (e) => { if (!menu.hidden && e.target.closest('a')) cerrar(false); });
    document.addEventListener('keydown', (e) => {
      if (menu.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); cerrar(true); return; }
      if (e.key === 'Tab') {
        const f = ciclo(); const i = f.indexOf(document.activeElement);
        e.preventDefault();
        f[i < 0 ? 0 : (i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
      }
    });
    window.addEventListener('resize', () => { if (!menu.hidden && innerWidth > 1180) cerrar(false); });
  }

  /* =========================================================
     Escenario: progreso de scroll → fase de la maqueta
     ========================================================= */
  function initStage() {
    const stage = $('.stage');
    if (!stage) return;
    const hot = $('#hotspots');
    const faseTxt = $('#fase-txt');
    /* Línea de la fase en la tarjeta 2 (el tramo de la obra es largo y la tarjeta no cambiaba): «4/10 Gunitado:» y,
       si la fase tiene glosa, la definición tal cual sale en las fichas. En el móvil la fase va bajo los botones. */
    const ahora = $('#obra-ahora');
    const OBRA = FASES.filter((f) => f.paso === 2 || f.id === 'replanteo' || f.id === 'llenado');
    const definicion = (nombre) => { for (const k in FICHAS) { const o = FICHAS[k].oficio.find((x) => x[0] === nombre); if (o) return o[1]; } return ''; };
    let ahoraId = '';
    function pintarAhora(f) {
      if (!ahora || f.id === ahoraId) return;
      ahoraId = f.id;
      const i = OBRA.indexOf(f);
      if (i < 0) { ahora.hidden = true; return; }
      const nombre = f.hud.replace(/^Fase: /, ''), glosas = (f.glosa || []).map((g) => [g, definicion(g)]).filter((g) => g[1]);
      let h = '<span class="step__ahora-n">' + (i + 1) + '/' + OBRA.length + '</span> <strong>' + esc(nombre.charAt(0).toUpperCase() + nombre.slice(1)) + '</strong>';
      if (glosas.length) h += '<span class="step__ahora-def">' + glosas.map((g) => '<b>' + esc(g[0]) + ':</b> ' + esc(g[1]) + '.').join(' ') + '</span>';
      ahora.innerHTML = h;
      ahora.hidden = false;
    }
    const btnModo = $$('.hud__btn');
    const pasos = $$('.step', stage);
    // Tramos de scroll (px desde el inicio del escenario) → t de la maqueta, con los cortes de AQF.FASES:
    // con la tarjeta 1 en pantalla, el plano y el replanteo; con la 2 (más alta: ver .step--obra), la obra
    // a ritmo constante; mientras entra la 3, el llenado de la piscina y la luz de tarde.
    let PTS = [[0, 0], [1, 1]], yTerminado = 0, yVer = 0;
    function tramos() {
      const vh = innerHeight;
      const s1 = pasos[0] ? pasos[0].offsetTop : vh;
      const s2 = pasos[1] ? pasos[1].offsetTop : vh * 2;
      const s3 = pasos[2] ? pasos[2].offsetTop : vh * 3;
      const card3 = pasos[2] && $('.step__card', pasos[2]);
      const topFijo = card3 ? parseFloat(getComputedStyle(card3).top) || 100 : 100;
      yTerminado = s3 - topFijo;
      yVer = yTerminado;
      PTS = [[0, 0], [s1 - vh * 0.3, 0], [s2 - vh * 0.3, tPaso(2)], [s3 - vh * 0.75, tPaso(3)], [yTerminado, 1], [yTerminado + 1, 1]];
      // Móvil: la ficha de la fase 3 no va fija y taparía la maqueta justo en el final (agua, césped, árboles).
      // La casa se termina mientras la ficha de la fase 2 sigue arriba y la maqueta se ve debajo;
      // la fase 3 entra con la casa ya acabada. (El paso de obra es más alto en móvil: ver .step--obra.)
      if (innerWidth < 768) {
        // (la excavación empieza con la tarjeta de la fase 2 ya fija arriba: antes empezaba con ella a media
        // pantalla y tapaba el vaso; mientras sube, todavía se ve el replanteo)
        const card2 = pasos[1] && $('.step__card', pasos[1]);
        const top2 = card2 ? parseFloat(getComputedStyle(card2).top) || 70 : 70;
        const fin = s3 - vh * 0.95, acab = fin - vh * 0.45, sube = s2 - top2;
        if (acab > sube + 10) PTS = [[0, 0], [s1 - vh * 0.45, 0], [sube, tPaso(2)], [acab, tPaso(3)], [fin, 1], [fin + 1, 1]];
        // "Terminado" lleva a la vista final, con la ficha ya fuera y la maqueta centrada con sus puntos
        if (card3) yVer = yTerminado + card3.offsetHeight + 100;
      }
    }
    const mapT = (y) => {
      if (y <= PTS[0][0]) return 0;
      for (let i = 1; i < PTS.length; i++) {
        if (y <= PTS[i][0]) { const a = PTS[i - 1], b = PTS[i]; return a[1] + (b[1] - a[1]) * ((y - a[0]) / (b[0] - a[0] || 1)); }
      }
      return 1;
    };
    // Inversa de mapT: el primer scroll en el que la fase llega a t
    const yDeT = (t) => {
      if (t <= 0) return 0;
      for (let i = 1; i < PTS.length; i++) {
        const a = PTS[i - 1], b = PTS[i];
        if (b[1] >= t && b[1] > a[1]) return a[0] + (b[0] - a[0]) * ((t - a[1]) / (b[1] - a[1]));
      }
      return PTS[PTS.length - 1][0];
    };
    let tPrev = -1, onPrev = null;
    function aplicar(t) {
      AQF.stage.t = t;
      if (Math.abs(t - tPrev) < 0.0005) return;
      tPrev = t;
      stage.style.setProperty('--t', t.toFixed(3));
      stage.style.setProperty('--sky', AQF.cielo(t).toFixed(3));
      const fase = faseDe(t).hud;
      if (faseTxt && faseTxt.textContent !== fase) faseTxt.textContent = fase;
      pintarAhora(faseDe(t));
      const term = t >= T_TERMINADO;
      btnModo.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.modo === 'terminado') === term)));
      stage.classList.toggle('is-terminado', term);
      stage.classList.toggle('is-plano', t < FASES[1].t);   // (el rótulo de la maqueta hace de cajetín del plano)
      const on = t >= T_PUNTOS && stage.classList.contains('is-3d');
      if (on !== onPrev && hot) { onPrev = on; hot.classList.toggle('is-on', on); hot.inert = !on; }
      emit('aqf:stage');
    }
    function medir() {
      if (AQF.stage.estatico) return;
      const r = stage.getBoundingClientRect();
      const total = Math.max(1, stage.offsetHeight - innerHeight);
      const y = clamp(-r.top, 0, total);
      AQF.stage.p = y / total;
      // k3: cuánto ha salido ya la tarjeta final (en móvil no va fija y deja la maqueta a la vista)
      const c3 = pasos[2] && $('.step__card', pasos[2]);
      AQF.stage.k3 = c3 ? clamp((y - yTerminado) / (c3.offsetHeight + 100), 0, 1) : 0;
      if (lapso) return;   // (durante el time-lapse de los botones, t la lleva él)
      aplicar(ETAPA_URL !== null ? ETAPA_URL : clamp(mapT(y), 0, 1));
    }
    /* Botones Plano/Terminado: la página se coloca de una vez en su sitio y la maqueta hace un time-lapse de la
       obra (o al revés, hasta el plano) con una cámara aérea fija, con aceleración y frenada: 0,6 s + 2,4 s por
       recorrido entero hacia «Terminado» y 0,6 s + 1,4 s hacia «Plano». Antes bajaba con scroll suave en ≈ 1 s y
       enseñaba fogonazos de fases sueltas. El HUD, el cielo y los puntos siguen al time-lapse (aplicar); la
       maqueta lee AQF.stage.lapso ({ k, de, a }) para su cámara. Cualquier gesto de scroll lo corta. */
    let lapso = null;
    const curvaLapso = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
    function pasoLapso(ahora) {
      if (!lapso) return;
      const k = clamp((ahora - lapso.t0) / lapso.dur, 0, 1);
      AQF.stage.lapso = { k: k, de: lapso.de, a: lapso.a };
      aplicar(lapso.de + (lapso.a - lapso.de) * curvaLapso(k));
      if (k < 1) requestAnimationFrame(pasoLapso); else cortarLapso();
    }
    function cortarLapso() {
      if (!lapso) return;
      lapso = null; AQF.stage.lapso = null;
      medir();
    }
    function lanzarLapso(a, top) {
      const de = AQF.stage.t || 0;
      if (Math.abs(a - de) < 0.002) { cortarLapso(); window.scrollTo({ top: top, behavior: 'instant' }); medir(); return; }
      lapso = { de: de, a: a, t0: performance.now(), dur: 600 + (a > de ? 2400 : 1400) * Math.abs(a - de) };
      AQF.stage.lapso = { k: 0, de: de, a: a };
      window.scrollTo({ top: top, behavior: 'instant' });
      requestAnimationFrame(pasoLapso);
    }
    ['wheel', 'touchstart'].forEach((ev) => window.addEventListener(ev, cortarLapso, { passive: true }));
    window.addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End| )/.test(e.key) || e.key === ' ') cortarLapso(); });
    function modoEstatico() {
      AQF.stage.estatico = RM.matches;
      stage.classList.toggle('is-static', RM.matches);
      if (RM.matches) { AQF.stage.p = 0; aplicar(ETAPA_URL !== null ? ETAPA_URL : stage.classList.contains('is-terminado') ? 1 : 0); } else medir();
    }
    // ?etapa / ?modo: lleva el scroll al sitio de esa fase (sin animación) y la deja fija
    function irAEtapa() {
      if (ETAPA_URL === null || AQF.stage.estatico) return;
      tramos();
      const y = MODO_TERMINADO_URL ? yVer + 2 : yDeT(ETAPA_URL);
      window.scrollTo({ top: stage.getBoundingClientRect().top + scrollY + y, behavior: 'instant' });
      medir();
    }
    let ticking = false;
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; medir(); }); } }, { passive: true });
    window.addEventListener('resize', () => { tramos(); medir(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { tramos(); medir(); });
    if (RM.addEventListener) RM.addEventListener('change', modoEstatico);
    // Cuando la maqueta está lista, revisar si toca mostrar los puntos
    new MutationObserver(() => { tPrev = -1; aplicar(AQF.stage.t); }).observe(stage, { attributes: true, attributeFilter: ['class'] });

    btnModo.forEach((b) => b.addEventListener('click', () => {
      const terminado = b.dataset.modo === 'terminado';
      emit('aqf:modo');
      if (AQF.stage.estatico) { aplicar(terminado ? 1 : 0); return; }
      tramos();
      const top = stage.getBoundingClientRect().top + scrollY + (terminado ? yVer + 2 : 0);
      // (sin el 3D no hay nada que contar: la página va a su sitio y ya está)
      if (RM.matches || !stage.classList.contains('is-3d')) { window.scrollTo({ top: top, behavior: 'auto' }); return; }
      lanzarLapso(terminado ? 1 : 0, top);
    }));
    $$('[data-girar]').forEach((b) => b.addEventListener('click', () => emit('aqf:girar', Number(b.dataset.girar))));

    tramos();
    modoEstatico();
    medir();
    if (ETAPA_URL !== null) {
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      irAEtapa();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(irAEtapa);
      window.addEventListener('load', irAEtapa, { once: true });
    }

    // Barra móvil: aparece al terminar el escenario
    const barra = () => {
      const fin = stage.getBoundingClientRect().bottom;
      document.body.classList.toggle('ver-barra', fin < innerHeight * 0.6);
    };
    window.addEventListener('scroll', barra, { passive: true });
    barra();
  }

  /* =========================================================
     Fichas técnicas (diálogo)
     ========================================================= */
  function initFichas() {
    const dlg = $('#ficha');
    if (!dlg || typeof dlg.showModal !== 'function') return;
    const titulo = $('#ficha-titulo'), cuerpo = $('#ficha-cuerpo'), accion = $('#ficha-accion');
    const pasos = $$('.ficha__paso', dlg);
    let actual = null, origen = null;

    function pintar(id) {
      const f = FICHAS[id];
      actual = id;
      titulo.textContent = f.titulo;
      let h = '<p class="ficha__res">' + esc(f.res) + '</p>';
      h += '<h3>Qué incluye</h3><ul class="ficha__incl">' + f.incluye.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>';
      h += '<h3>Así lo llamamos en obra</h3><ul class="ficha__incl">' + f.oficio.map((o) => '<li><strong>' + esc(o[0]) + ':</strong> ' + esc(o[1]) + '</li>').join('') + '</ul>';
      h += '<h3>Plazo y precio orientativo</h3><dl class="ficha__datos"><div><dt>Plazo</dt><dd>' + esc(f.plazo) + '</dd></div>';
      f.precios.forEach((p) => { h += '<div><dt>' + esc(p[0]) + '</dt><dd>' + esc(textoPrecio(p[1])) + '</dd></div>'; });
      h += '</dl>';
      if (f.sinPrecio) h += '<p class="hint">' + esc(f.sinPrecio) + '</p>';
      h += '<p class="nota-precio">' + NOTA_PRECIO + '</p>';
      // "Calcular" va junto al precio; el WhatsApp, fijo al pie de la ficha (siempre a la vista)
      if (f.calc) h += '<div class="ficha__cta"><button type="button" class="btn btn--line" data-calc="' + f.calc + '">' + esc(f.calcTxt) + '</button></div>';
      cuerpo.innerHTML = h;
      cuerpo.scrollTop = 0;
      const wa = '<a class="btn btn--wa" target="_blank" rel="noopener" href="' + esc(waURL('Hola Diego, he visto la ficha de «' + f.titulo + '» en la web de Aquareforma y quiero pedir presupuesto.')) + '"><svg class="ico" aria-hidden="true"><use href="#i-wa"/></svg>Preguntar a Diego por WhatsApp</a>';
      if (accion) accion.innerHTML = wa; else cuerpo.insertAdjacentHTML('beforeend', '<div class="ficha__cta">' + wa + '</div>');
      const i = ORDEN_FICHAS.indexOf(id);
      const prev = ORDEN_FICHAS[(i + ORDEN_FICHAS.length - 1) % ORDEN_FICHAS.length], next = ORDEN_FICHAS[(i + 1) % ORDEN_FICHAS.length];
      // El espacio separa "Anterior" del título también para el lector de pantalla ("Anterior Pladur y pintura")
      pasos[0].innerHTML = '<small>Anterior</small> ' + esc(FICHAS[prev].titulo); pasos[0].dataset.id = prev;
      pasos[1].innerHTML = '<small>Siguiente</small> ' + esc(FICHAS[next].titulo); pasos[1].dataset.id = next;
      AQF.ficha = id;
      emit('aqf:ficha', { id: id });
    }
    function abrir(id, trigger) {
      if (!FICHAS[id]) return;
      origen = trigger || origen;
      pintar(id);
      const st = $('.stage'); if (st) st.classList.add('is-ficha');
      if (!dlg.open) dlg.showModal();
    }
    function cerrar() { if (dlg.open) dlg.close(); }
    dlg.addEventListener('close', () => {
      const st = $('.stage'); if (st) st.classList.remove('is-ficha');
      AQF.ficha = null;
      emit('aqf:ficha', { id: null });
      actual = null;
      let vuelta = origen;
      if (vuelta && (vuelta.closest('[inert]') || !vuelta.offsetParent)) vuelta = $('.fichas-lista [data-ficha="' + (vuelta.dataset.ficha || '') + '"]');
      if (vuelta && vuelta.focus) vuelta.focus({ preventScroll: true });
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) cerrar();
      const c = e.target.closest('[data-calc]');
      if (c) { cerrar(); irASimulador(c.dataset.calc); }
    });
    $('.ficha__cerrar', dlg).addEventListener('click', cerrar);
    pasos.forEach((b) => b.addEventListener('click', () => { if (b.dataset.id) pintar(b.dataset.id); }));
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ficha]');
      if (b && !dlg.contains(b)) abrir(b.dataset.ficha, b);
    });
    AQF.abrirFicha = abrir;
    // Señalar un botón de la tarjeta (puntero o foco) enseña el rótulo de su punto en la maqueta
    const lista = $('.fichas-lista');
    if (lista) {
      const resalta = (e, si) => {
        const b = e.target.closest && e.target.closest('[data-ficha]');
        const h = b && $('#hotspots .hotspot[data-ficha="' + b.dataset.ficha + '"]');
        if (h) h.classList.toggle('is-resalta', si);
      };
      lista.addEventListener('pointerover', (e) => resalta(e, true));
      lista.addEventListener('pointerout', (e) => resalta(e, false));
      lista.addEventListener('focusin', (e) => resalta(e, true));
      lista.addEventListener('focusout', (e) => resalta(e, false));
    }
    // ?ficha=<id>: abre esa ficha al cargar (capturas)
    const fichaUrl = BUSCA.get('ficha');
    if (fichaUrl && FICHAS[fichaUrl]) abrir(fichaUrl);
  }

  function irASimulador(tipo) {
    const r = $('#sim input[name="tipo"][value="' + tipo + '"]');
    if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
    const sec = $('#calcula');
    if (sec) sec.scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth', block: 'start' });
    if (r) setTimeout(() => r.focus({ preventScroll: true }), RM.matches ? 0 : 700);
  }

  /* =========================================================
     Pestañas accesibles (piscinas y comparador)
     ========================================================= */
  function tablist(list, onSelect) {
    const tabs = $$('[role="tab"]', list);
    function sel(tab, foco) {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      onSelect(tab);
      if (foco) tab.focus();
      // En móvil la tira de pestañas se desplaza: deja visible la elegida
      if (list.scrollWidth > list.clientWidth + 1) {
        const lr = list.getBoundingClientRect(), tr = tab.getBoundingClientRect();
        const dx = tr.left < lr.left ? tr.left - lr.left - 16 : tr.right > lr.right ? tr.right - lr.right + 16 : 0;
        if (dx) list.scrollBy({ left: dx, behavior: RM.matches ? 'auto' : 'smooth' });
      }
    }
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => sel(t, false));
      t.addEventListener('keydown', (e) => {
        let j = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % tabs.length;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + tabs.length) % tabs.length;
        if (e.key === 'Home') j = 0;
        if (e.key === 'End') j = tabs.length - 1;
        if (j !== null) { e.preventDefault(); sel(tabs[j], true); }
      });
    });
  }
  function initTipos() {
    const list = $('.tipos__tabs');
    if (!list) return;
    tablist(list, (tab) => {
      $$('.tipo').forEach((p) => { p.hidden = p.id !== tab.getAttribute('aria-controls'); });
    });
  }

  /* =========================================================
     Comparador antes / después
     ========================================================= */
  function initComparador() {
    const marco = $('#comp-marco'), tir = $('#comp-tirador');
    if (!marco || !tir) return;
    const antes = $('#comp-antes'), despues = $('#comp-despues'), pie = $('#comp-pie'), panel = $('#comp-panel');
    let pos = 50;
    function set(v) {
      pos = clamp(Math.round(v * 10) / 10, 0, 100);
      marco.style.setProperty('--pos', pos + '%');
      tir.setAttribute('aria-valuenow', String(Math.round(pos)));
      tir.setAttribute('aria-valuetext', Math.round(pos) + ' % antes, ' + Math.round(100 - pos) + ' % después');
    }
    function desdeX(x) { const r = marco.getBoundingClientRect(); set(((x - r.left) / r.width) * 100); }
    let arrastre = null;
    marco.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      arrastre = { id: e.pointerId, x: e.clientX, y: e.clientY, activo: e.pointerType === 'mouse' || e.target === tir || tir.contains(e.target) };
      if (arrastre.activo) { try { marco.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ } desdeX(e.clientX); }
    });
    marco.addEventListener('pointermove', (e) => {
      if (!arrastre || e.pointerId !== arrastre.id) return;
      if (!arrastre.activo) {
        // en táctil, solo arrastre horizontal (el vertical hace scroll)
        if (Math.abs(e.clientX - arrastre.x) > 8 && Math.abs(e.clientX - arrastre.x) > Math.abs(e.clientY - arrastre.y)) { arrastre.activo = true; try { marco.setPointerCapture(e.pointerId); } catch (err) { /* */ } } else return;
      }
      desdeX(e.clientX);
    });
    const fin = (e) => { if (arrastre && e.pointerId === arrastre.id) { if (!arrastre.activo && e.type === 'pointerup') desdeX(e.clientX); arrastre = null; } };
    marco.addEventListener('pointerup', fin); marco.addEventListener('pointercancel', fin);
    tir.addEventListener('keydown', (e) => {
      const paso = e.shiftKey ? 10 : 5;
      const k = e.key;
      let v = null;
      if (k === 'ArrowLeft' || k === 'ArrowDown') v = pos - paso;
      if (k === 'ArrowRight' || k === 'ArrowUp') v = pos + paso;
      if (k === 'PageDown') v = pos - 20;
      if (k === 'PageUp') v = pos + 20;
      if (k === 'Home') v = 0;
      if (k === 'End') v = 100;
      if (v !== null) { e.preventDefault(); set(v); }
    });
    const lista = $('.comp__tabs');
    if (lista) tablist(lista, (tab) => {
      const par = PARES[tab.dataset.par];
      if (!par) return;
      panel.setAttribute('aria-labelledby', tab.id);
      const src = (id) => ({ src: unsplash(id, 1400, 933), srcset: unsplash(id, 700, 467) + ' 700w, ' + unsplash(id, 1400, 933) + ' 1400w' });
      const a = src(par.antes), d = src(par.despues);
      antes.srcset = a.srcset; antes.src = a.src; antes.alt = par.antesAlt;
      despues.srcset = d.srcset; despues.src = d.src; despues.alt = par.despuesAlt;
      // "1–2 semanas" no se parte tras la raya en pantallas estrechas
      pie.innerHTML = esc(par.pie).replace(/(\d+–\d+) (semanas)/g, '<span class="nw">$1' + NB + '$2</span>');
      set(50);
    });
    set(50);
  }

  /* =========================================================
     Simulador "Calcula tu obra"
     ========================================================= */
  function initSimulador() {
    const form = $('#sim');
    if (!form) return;
    const el = {
      m2r: $('#m2-r'), m2n: $('#m2-n'), m2hint: $('#m2-hint'), m2label: $('#m2-label'),
      udsr: $('#uds-r'), udsn: $('#uds-n'),
      largor: $('#largo-r'), largon: $('#largo-n'), anchor: $('#ancho-r'), anchon: $('#ancho-n'), profr: $('#prof-r'), profn: $('#prof-n'),
      rango: $('#sim-rango'), que: $('#sim-que'), plazo: $('#sim-plazo'), barra: $('#sim-barra'), desglose: $('#sim-desglose'),
      svg: $('#sim-svg'), piePlano: $('#sim-plano-pie'), wa: $('#sim-wa'), mail: $('#sim-mail'), zona: $('#sim-zona'), estado: $('#sim-estado'),
      leyenda: $('[data-leyenda="calidad"]')
    };
    const bloque = (n) => $$('[data-bloque="' + n + '"]', form);
    const show = (n, on) => bloque(n).forEach((b) => { b.hidden = !on; });
    const val = (name) => { const r = $('input[name="' + name + '"]:checked', form); return r ? r.value : null; };
    const fill = (r) => { const p = ((Number(r.value) - Number(r.min)) / (Number(r.max) - Number(r.min))) * 100; r.style.setProperty('--fill', p.toFixed(1) + '%'); };
    const pares = [[el.m2r, el.m2n], [el.udsr, el.udsn], [el.largor, el.largon], [el.anchor, el.anchon], [el.profr, el.profn]];
    const entero = (n) => n.inputMode === 'numeric';
    // Valor que ve el usuario: el campo numérico si es válido (admite decimales que el deslizador
    // no puede representar); si no, el del deslizador. Así cifra, plano y mensaje siempre coinciden.
    const leer = (r, n) => {
      const s = n.value, v = Number(s);
      if (s === '' || !isFinite(v) || v < Number(r.min) || v > Number(r.max)) return Number(r.value);
      return entero(n) ? Math.round(v) : v;
    };
    pares.forEach(([r, n]) => {
      r.addEventListener('input', () => { n.value = r.value; fill(r); calcular(); });
      n.addEventListener('input', () => { const v = Number(n.value); if (n.value !== '' && isFinite(v) && v >= Number(r.min) && v <= Number(r.max)) { r.value = v; fill(r); calcular(); } });
      n.addEventListener('change', () => {
        let v = n.value === '' ? NaN : Number(n.value);
        if (!isFinite(v)) v = Number(r.value);
        v = clamp(entero(n) ? Math.round(v) : v, Number(r.min), Number(r.max));
        n.value = v; r.value = v; fill(r); calcular();
      });
      fill(r);
    });

    function cambiarTipo() {
      const tipo = val('tipo'), cfg = SIM[tipo];
      show('m2', cfg.med === 'm2'); show('uds', cfg.med === 'uds'); show('fijo', cfg.med === 'fijo'); show('piscina', cfg.med === 'piscina');
      show('calidad', tipo !== 'piscina'); show('tipoPiscina', tipo === 'piscina');
      show('extras', tipo === 'piscina');
      if (el.leyenda) el.leyenda.textContent = tipo === 'piscina' ? 'Tipo de piscina' : 'Calidad';
      if (cfg.med === 'm2') {
        el.m2r.min = el.m2n.min = cfg.min; el.m2r.max = el.m2n.max = cfg.max;
        // Paso de 1 m²: con paso 5 y mínimos como 4, el deslizador no podía valer 20 o 25 y se desalineaba del campo
        el.m2r.step = el.m2n.step = 1;
        el.m2r.value = el.m2n.value = cfg.def; fill(el.m2r);
        el.m2hint.textContent = cfg.hint;
      }
      calcular();
    }

    let ultimo = null;
    // Redondeo a centenas por el método del mayor resto: las partes suman el objetivo
    function repartir(vals, objetivo) {
      const out = vals.map((v) => Math.floor(v / 100) * 100);
      let k = Math.round((objetivo - out.reduce((s, v) => s + v, 0)) / 100);
      const orden = vals.map((v, i) => [v - out[i], i]).sort((x, y) => y[0] - x[0]);
      for (let j = 0; k > 0 && orden.length; j = (j + 1) % orden.length, k--) out[orden[j][1]] += 100;
      return out;
    }
    function calcular() {
      const tipo = val('tipo'), P = PRECIOS, partes = [];
      let min = 0, max = 0, plazo = 'Según tamaño y complejidad', que = '', medida = '', nombre = '';
      if (tipo === 'piscina') {
        const L = leer(el.largor, el.largon), A = leer(el.anchor, el.anchon), prof = leer(el.profr, el.profn);
        const area = L * A, tp = val('tipoPiscina') || 'clasica', f = P.piscina.factorTipo[tp];
        const v0 = area * P.piscina.porM2Lamina[0], v1 = area * P.piscina.porM2Lamina[1];
        partes.push({ t: 'Vaso: ' + NF1.format(area) + NB + 'm² × ' + NF.format(P.piscina.porM2Lamina[0]) + '–' + NF.format(P.piscina.porM2Lamina[1]) + NB + '€/m²', a: v0, b: v1 });
        // largo × ancho × porM2Lamina × factorTipo (+ extras) (× 1,08 si la profundidad supera 1,6 m)
        const va = v0 * f, vb = v1 * f;
        if (f !== 1) partes.push({ t: 'Desbordante (× ' + String(f).replace('.', ',') + ')', a: va - v0, b: vb - v1, adj: true });
        min = va; max = vb;
        $$('input[name="extra"]:checked', form).forEach((x) => { const r = P.piscina.extras[x.value]; partes.push({ t: NOMBRE_EXTRA[x.value], a: r[0], b: r[1] }); min += r[0]; max += r[1]; });
        if (prof > 1.6) { const pa = min * P.piscina.profundidadMas16, pb = max * P.piscina.profundidadMas16; partes.push({ t: 'Más de 1,6 m de profundidad (+' + Math.round(P.piscina.profundidadMas16 * 100) + NB + '%)', a: pa, b: pb, adj: true }); min += pa; max += pb; }
        plazo = 'Unas 6 semanas';
        nombre = 'Piscina ' + (tp === 'desbordante' ? 'desbordante' : 'clásica') + ' de hormigón proyectado';
        medida = NFm.format(L) + ' × ' + NFm.format(A) + NB + 'm, ' + NFm.format(prof) + NB + 'm de profundidad máxima';
        que = nombre + ' de ' + medida + '.';
      } else {
        const it = P[tipo], cal = val('calidad') || 'media', q = P.calidad[cal];
        let s0 = 0, s1 = 0;
        nombre = it.nombre;
        if (it.fijo) {
          const u = tipo === 'clima' ? leer(el.udsr, el.udsn) : 1;
          partes.push({ t: (u > 1 ? u + ' equipos × ' : 'Precio por unidad: ') + rango(it.fijo[0], it.fijo[1]), a: it.fijo[0] * u, b: it.fijo[1] * u });
          s0 = it.fijo[0] * u; s1 = it.fijo[1] * u;
          medida = tipo === 'clima' ? u + (u === 1 ? ' equipo' : ' equipos') : '1 unidad';
        } else {
          const m2 = leer(el.m2r, el.m2n);
          if (it.base) { partes.push({ t: 'Parte fija (base)', a: it.base[0], b: it.base[1] }); s0 += it.base[0]; s1 += it.base[1]; }
          partes.push({ t: 'Superficie: ' + NF.format(m2) + NB + 'm² × ' + NF.format(it.porM2[0]) + '–' + NF.format(it.porM2[1]) + NB + '€/m²', a: m2 * it.porM2[0], b: m2 * it.porM2[1] });
          s0 += m2 * it.porM2[0]; s1 += m2 * it.porM2[1];
          medida = NF.format(m2) + NB + 'm²';
        }
        min = s0 * q; max = s1 * q;
        if (q !== 1) partes.push({ t: 'Calidad ' + NOMBRE_CALIDAD[cal] + ' (× ' + String(q).replace('.', ',') + ')', a: min - s0, b: max - s1, adj: true });
        if (it.plazo) plazo = it.plazo;
        que = it.nombre + ', ' + medida + ', calidad ' + NOMBRE_CALIDAD[cal] + '.';
      }
      min = r100(min); max = r100(max); if (max <= min) max = min + 100;
      // El desglose se redondea de forma que sume exactamente el total mostrado
      const ra = repartir(partes.map((p) => p.a), min), rb = repartir(partes.map((p) => p.b), max);
      partes.forEach((p, i) => { p.ra = ra[i]; p.rb = rb[i]; });
      el.rango.textContent = rango(min, max);
      el.que.textContent = que;
      el.plazo.textContent = plazo;
      // Desglose ilustrativo
      const pos = partes.filter((p) => p.a + p.b > 0);
      const total = pos.reduce((s, p) => s + (p.a + p.b) / 2, 0) || 1;
      el.barra.innerHTML = pos.map((p, i) => '<span class="seg-' + (p.adj ? 2 : (i % 8 === 2 ? 3 : i % 8)) + '" style="flex-grow:' + ((p.a + p.b) / 2 / total).toFixed(4) + '"></span>').join('');
      el.desglose.innerHTML = partes.map((p, i) => {
        const neg = p.a + p.b < 0;
        const v = neg ? '−' + rango(-p.ra, -p.rb) : rango(p.ra, p.rb);
        const k = neg ? '' : '<i class="seg-' + (p.adj ? 2 : (pos.indexOf(p) % 8 === 2 ? 3 : pos.indexOf(p) % 8)) + '"></i>';
        // Los rangos ("60–90 €/m²") no se parten tras la raya en pantallas estrechas
        const txt = esc(p.t).replace(/\d[\d.,]*–\d[\d.,]*(?: [^\s<]+)?/g, '<span class="nw">$&</span>');
        return '<li>' + (k || '<i></i>') + '<span>' + txt + '</span><b>' + v + '</b></li>';
      }).join('');
      dibujarPlano(tipo);
      // Mensajes
      ultimo = { nombre: nombre, medida: medida, rango: rango(min, max), plazo: plazo, tipo: tipo };
      actualizarMail();
    }
    function mensaje() {
      const z = el.zona.value;
      const tipo = ultimo.tipo;
      let m = 'Hola Diego, he usado la calculadora de la web de Aquareforma:\n';
      m += '- Trabajo: ' + ultimo.nombre + '\n';
      m += '- Medidas: ' + ultimo.medida + '\n';
      if (tipo === 'piscina') {
        const ex = $$('input[name="extra"]:checked', form).map((x) => NOMBRE_EXTRA[x.value]);
        m += '- Extras: ' + (ex.length ? ex.join(', ') : 'ninguno') + '\n';
      } else {
        m += '- Calidad: ' + NOMBRE_CALIDAD[val('calidad') || 'media'] + '\n';
      }
      m += '- Rango orientativo: ' + ultimo.rango + ' (IVA no incluido)\n';
      m += '- Plazo de referencia: ' + ultimo.plazo + '\n';
      if (z) m += '- Zona: ' + z + '\n';
      m += '¿Cuándo podéis venir a verlo y medir?';
      return m;
    }
    function actualizarMail() { el.mail.href = mailURL('Presupuesto: ' + ultimo.nombre, mensaje()); }
    el.zona.addEventListener('change', actualizarMail);
    el.wa.addEventListener('click', () => {
      const url = waURL(mensaje());
      form.dataset.ultimoEnvio = url;
      window.open(url, '_blank', 'noopener');
      el.estado.innerHTML = 'Se ha abierto WhatsApp con tus datos. Si no se ha abierto, <a href="' + esc(url) + '" target="_blank" rel="noopener">pulsa aquí</a>.';
    });

    // Plano acotado (SVG) que se redibuja
    function dibujarPlano(tipo) {
      const cfg = SIM[tipo];
      let s = '<defs><pattern id="sp-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v6" stroke="#ffd43b" stroke-width="1.4"/></pattern></defs>';
      for (let x = 0; x <= 400; x += 20) s += '<path class="sp-rejilla" d="M' + x + ' 0V300"/>';
      for (let y = 0; y <= 300; y += 20) s += '<path class="sp-rejilla" d="M0 ' + y + 'H400"/>';
      const tick = (x, y, h) => (h ? '<path class="sp-cota" d="M' + (x - 5) + ' ' + (y + 5) + 'l10 -10"/>' : '<path class="sp-cota" d="M' + (x - 5) + ' ' + (y + 5) + 'l10 -10"/>');
      if (cfg.med === 'm2') {
        const m2 = leer(el.m2r, el.m2n);
        const cols = Math.max(1, Math.ceil(Math.sqrt(m2 * 1.5))), rows = Math.ceil(m2 / cols);
        const c = Math.min(320 / cols, 200 / rows, 44);
        const w = cols * c, hh = rows * c, x0 = (400 - w) / 2, y0 = 46 + (210 - hh) / 2;
        for (let i = 0; i < m2; i++) {
          const cx = x0 + (i % cols) * c, cy = y0 + Math.floor(i / cols) * c;
          s += '<rect class="sp-celda" x="' + cx.toFixed(1) + '" y="' + cy.toFixed(1) + '" width="' + c.toFixed(1) + '" height="' + c.toFixed(1) + '"/>';
        }
        s += '<text class="sp-txt sp-txt--g" x="200" y="30" text-anchor="middle">' + NF.format(m2) + ' m²</text>';
        el.piePlano.textContent = 'Cada cuadro es 1' + NB + 'm². Plano ilustrativo.';
      } else if (cfg.med === 'uds') {
        const u = leer(el.udsr, el.udsn);
        s += '<path class="sp-linea" d="M30 70H370"/><text class="sp-txt" x="30" y="58">Pared</text>';
        for (let i = 0; i < u; i++) {
          const x = 30 + ((i + 0.5) * 340) / u - 32;
          s += '<rect class="sp-agua" x="' + x.toFixed(1) + '" y="76" width="64" height="22" rx="3"/><path class="sp-fino" d="M' + (x + 8).toFixed(1) + ' 92h48"/>';
          s += '<path class="sp-fino" d="M' + (x + 14).toFixed(1) + ' 110c4 6 4 12 0 18 M' + (x + 32).toFixed(1) + ' 110c4 6 4 12 0 18 M' + (x + 50).toFixed(1) + ' 110c4 6 4 12 0 18"/>';
          s += '<text class="sp-txt" x="' + (x + 32).toFixed(1) + '" y="160" text-anchor="middle">Split ' + (i + 1) + '</text>';
        }
        s += '<text class="sp-txt sp-txt--g" x="200" y="230" text-anchor="middle">' + u + (u === 1 ? ' equipo' : ' equipos') + '</text>';
        el.piePlano.textContent = 'Un equipo por estancia. Plano ilustrativo.';
      } else if (cfg.med === 'fijo') {
        s += '<rect class="sp-fino" x="80" y="70" width="240" height="100" rx="30" stroke-dasharray="6 5"/><text class="sp-txt" x="200" y="62" text-anchor="middle">Bañera antigua</text>';
        s += '<rect class="sp-agua" x="100" y="190" width="200" height="80"/><circle class="sp-fino" cx="270" cy="230" r="9"/><path class="sp-fino" d="M264 230h12 M270 224v12"/>';
        s += '<text class="sp-txt" x="200" y="290" text-anchor="middle">Plato de ducha a ras de suelo</text>';
        s += '<path class="sp-extra" d="M200 176v8 M195 180l5 6 5-6"/>';
        el.piePlano.textContent = 'Cambio de bañera por plato de ducha. Plano ilustrativo.';
      } else {
        const L = leer(el.largor, el.largon), A = leer(el.anchor, el.anchon), prof = leer(el.profr, el.profn);
        const ex = {}; $$('input[name="extra"]:checked', form).forEach((x) => { ex[x.value] = true; });
        const desb = val('tipoPiscina') === 'desbordante';
        const k = Math.min(300 / L, 120 / A), w = L * k, h = A * k, x0 = (400 - w) / 2, y0 = 34 + (130 - h) / 2;
        // Planta
        s += '<rect class="sp-agua" x="' + x0.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '"/>';
        if (desb) s += '<path class="sp-fino" d="M' + x0.toFixed(1) + ' ' + (y0 - 6).toFixed(1) + 'h' + w.toFixed(1) + '"/><text class="sp-txt" x="' + (x0 + w).toFixed(1) + '" y="' + (y0 - 10).toFixed(1) + '" text-anchor="end">Borde desbordante</text>';
        if (ex.playa) s += '<rect x="' + x0.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + (w * 0.24).toFixed(1) + '" height="' + h.toFixed(1) + '" fill="url(#sp-hatch)" class="sp-extra"/>';
        if (ex.escalera) for (let i = 1; i <= 3; i++) s += '<path class="sp-extra" d="M' + (x0 + w - i * 9).toFixed(1) + ' ' + (y0 + h).toFixed(1) + 'v-' + (Math.min(h, 40)).toFixed(1) + '"/>';
        if (ex.cascada) s += '<path class="sp-extra" d="M' + (x0 + w + 6).toFixed(1) + ' ' + (y0 + h * 0.2).toFixed(1) + 'v' + (h * 0.6).toFixed(1) + '" stroke-width="5"/>';
        if (ex.led) [0.25, 0.5, 0.75].forEach((f) => { s += '<circle class="sp-extra-r" cx="' + (x0 + w * f).toFixed(1) + '" cy="' + (y0 + 4).toFixed(1) + '" r="3"/><circle class="sp-extra-r" cx="' + (x0 + w * f).toFixed(1) + '" cy="' + (y0 + h - 4).toFixed(1) + '" r="3"/>'; });
        if (ex.bombaCalor) s += '<rect class="sp-extra-r" x="' + (x0 + w + 14).toFixed(1) + '" y="' + (y0 + h - 22).toFixed(1) + '" width="26" height="22"/><text class="sp-txt sp-txt--a" x="' + (x0 + w + 27).toFixed(1) + '" y="' + (y0 + h + 14).toFixed(1) + '" text-anchor="middle">BC</text>';
        // Cotas de planta
        const yc = y0 + h + 16;
        s += '<path class="sp-cota" d="M' + x0.toFixed(1) + ' ' + yc.toFixed(1) + 'h' + w.toFixed(1) + ' M' + x0.toFixed(1) + ' ' + (yc - 6).toFixed(1) + 'v12 M' + (x0 + w).toFixed(1) + ' ' + (yc - 6).toFixed(1) + 'v12"/>' + tick(x0, yc) + tick(x0 + w, yc);
        s += '<text class="sp-txt" x="200" y="' + (yc + 14).toFixed(1) + '" text-anchor="middle">' + NF2.format(L) + ' m</text>';
        const xc = x0 - 16;
        s += '<path class="sp-cota" d="M' + xc.toFixed(1) + ' ' + y0.toFixed(1) + 'v' + h.toFixed(1) + ' M' + (xc - 6).toFixed(1) + ' ' + y0.toFixed(1) + 'h12 M' + (xc - 6).toFixed(1) + ' ' + (y0 + h).toFixed(1) + 'h12"/>' + tick(xc, y0) + tick(xc, y0 + h);
        s += '<text class="sp-txt" x="' + (xc - 8).toFixed(1) + '" y="' + (y0 + h / 2 + 4).toFixed(1) + '" text-anchor="end">' + NF2.format(A) + '</text>';
        // Sección longitudinal
        const sy = 226, dk = 22, xs0 = x0, xs1 = x0 + w;
        const pf = Math.max(prof, 1.2), dPlaya = 0.3, xPl = ex.playa ? xs0 + w * 0.24 : xs0;
        const yShallow = sy + (ex.playa ? dPlaya : Math.min(1.2, prof)) * dk, yDeep = sy + prof * dk;
        let poly = 'M' + xs0.toFixed(1) + ' ' + sy + 'V' + yShallow.toFixed(1);
        if (ex.playa) poly += 'H' + xPl.toFixed(1) + 'L' + (xPl + 14).toFixed(1) + ' ' + (sy + Math.min(1.2, prof) * dk).toFixed(1);
        poly += 'L' + xs1.toFixed(1) + ' ' + yDeep.toFixed(1) + 'V' + sy;
        s += '<path class="sp-agua" d="' + poly + 'Z"/>';
        s += '<path class="sp-fino" d="M' + (xs0 - 20).toFixed(1) + ' ' + sy + 'H' + xs0.toFixed(1) + ' M' + xs1.toFixed(1) + ' ' + sy + 'H' + (xs1 + 20).toFixed(1) + '"/>';
        s += '<path class="sp-cota" d="M' + (xs1 + 14).toFixed(1) + ' ' + sy + 'V' + yDeep.toFixed(1) + ' M' + (xs1 + 8).toFixed(1) + ' ' + yDeep.toFixed(1) + 'h12"/>';
        s += '<text class="sp-txt' + (prof > 1.6 ? ' sp-txt--a' : '') + '" x="' + (xs1 + 20).toFixed(1) + '" y="' + ((sy + yDeep) / 2 + 4).toFixed(1) + '">' + NF2.format(prof) + '</text>';
        s += '<text class="sp-txt" x="' + xs0.toFixed(1) + '" y="' + (sy - 8) + '">Sección</text>';
        s += '<text class="sp-txt" x="' + xs0.toFixed(1) + '" y="26">Planta</text>';
        el.piePlano.textContent = 'Lámina de agua: ' + NF1.format(L * A) + ' m². Plano ilustrativo, cotas en metros.';
        void pf;
      }
      el.svg.innerHTML = '<title id="sim-svg-t">Plano acotado de lo que estás calculando</title>' + s;
    }

    form.addEventListener('change', (e) => {
      if (e.target.name === 'tipo') cambiarTipo(); else if (e.target.name !== 'zona') calcular();
    });
    form.addEventListener('submit', (e) => e.preventDefault());
    cambiarTipo();
    AQF.sim = { calcular: calcular, mensaje: () => mensaje() };
  }

  /* =========================================================
     Método: diagrama de Gantt (ilustrativo)
     ========================================================= */
  function initGantt() {
    const g = $('#gantt');
    if (!g) return;
    const cols = $('#gantt-cols'), filas = $('#gantt-filas');
    const lis = $$('li', filas);
    lis.forEach((li) => { const n = $('.gantt__nom', li); n.setAttribute('data-n', li.dataset.paso); });
    const fondo = document.createElement('div'); fondo.className = 'gantt__fondo'; fondo.setAttribute('aria-hidden', 'true'); filas.prepend(fondo);
    const MODOS = { bano: { n: 2, obra: '1–2 semanas', varDesde: 1 }, piscina: { n: 6, obra: 'unas 6 semanas', varDesde: 5.4 } };
    function pintar(modo) {
      const cfg = MODOS[modo], n = cfg.n;
      const A = 21, O = 47, E = 13, D = 19;
      const xA = (u) => u * A, xW = (w) => A + (w / n) * O, xE = (u) => A + O + u * E, xD = (u) => A + O + E + u * D;
      const movil = innerWidth < 768;
      // Cabecera de columnas
      let c = '<span class="gantt__col" style="left:0;width:' + A + '%">' + (movil ? 'Antes' : 'Antes de la obra') + '</span>';
      for (let i = 1; i <= n; i++) c += '<span class="gantt__col gantt__col--obra" style="left:' + xW(i - 1) + '%;width:' + (O / n) + '%">' + (movil || n > 3 ? 'S' + i : 'Semana ' + i) + '</span>';
      c += '<span class="gantt__col" style="left:' + (A + O) + '%;width:' + E + '%">Entrega</span>';
      c += '<span class="gantt__col gantt__col--despues" style="left:' + (A + O + E) + '%;width:' + D + '%">Después</span>';
      c += '<span class="g-el g-etq" style="left:' + (xW(0) + 0.6) + '%;top:-6px">Obra: ' + cfg.obra + '</span>';
      cols.innerHTML = c;
      fondo.innerHTML = '<span class="f-obra" style="left:' + A + '%;width:' + O + '%"></span><span style="left:' + (A + O) + '%;width:' + E + '%"></span><span class="f-despues" style="left:' + (A + O + E) + '%;width:' + D + '%"></span>' +
        Array.from({ length: n - 1 }, (_, i) => '<span style="left:' + xW(i + 1) + '%;width:0"></span>').join('');
      const bar = (l, r, cls) => '<span class="g-el g-bar ' + (cls || '') + '" style="left:' + l.toFixed(2) + '%;width:' + (r - l).toFixed(2) + '%"></span>';
      const hito = (x) => '<span class="g-el g-hito" style="left:' + x.toFixed(2) + '%"></span>';
      const etq = (x, t) => '<span class="g-el g-etq" style="left:' + x.toFixed(2) + '%">' + t + '</span>';
      const fotos = () => Array.from({ length: n }, (_, i) => '<span class="g-el g-foto" style="left:' + xW(i + 0.82).toFixed(2) + '%"></span>').join('');
      const R = {
        1: bar(xA(0.03), xA(0.22)),
        2: bar(xA(0.22), xA(0.36)) + etq(xA(0.39), '24–48' + NB + 'h'),
        3: bar(xA(0.3), xA(0.84), 'g-bar--var'),
        4: hito(xA(0.88)),
        5: hito(xA(0.96)),
        6: bar(xA(0.9), modo === 'bano' ? xW(0.6) : xW(3.4)),
        7: bar(xA(0.02), xD(0.97), 'g-bar--resp'),
        8: fotos(),
        9: bar(xE(0.06), xE(0.56)),
        10: hito(xE(0.78)),
        11: bar(xD(0.04), xD(0.9), 'g-bar--sigue') + etq(xD(0.1), '2' + NB + 'años'),
        12: bar(xD(0.04), xD(0.9), 'g-bar--sigue')
      };
      // la obra en sí: tramo variable al final (1–2 semanas / unas 6)
      lis.forEach((li) => { $('.gantt__pista', li).innerHTML = R[li.dataset.paso] || ''; });
      fondo.insertAdjacentHTML('beforeend', '<span class="f-var" style="left:' + xW(cfg.varDesde) + '%;width:' + (xW(n) - xW(cfg.varDesde)) + '%;background:repeating-linear-gradient(45deg, rgba(10,110,158,.12) 0 2px, transparent 2px 8px)"></span>');
      g.dataset.modo = modo;
    }
    $$('input[name="gantt-modo"]', g).forEach((r) => r.addEventListener('change', () => pintar(r.value)));
    let w = innerWidth;
    window.addEventListener('resize', () => { if ((w < 768) !== (innerWidth < 768)) { w = innerWidth; pintar(g.dataset.modo); } });
    pintar('bano');
  }

  /* =========================================================
     Plano de situación (SVG) con las 19 zonas
     ========================================================= */
  function initSituacion() {
    const svg = $('#situacion-svg');
    if (!svg) return;
    const lng0 = -5.45, lat1 = 37.12, kx = 600 * Math.cos(36.7 * Math.PI / 180), ky = 600, ox = 19, oy = 8;
    const X = (lng) => ox + (lng - lng0) * kx, Y = (lat) => oy + (lat1 - lat) * ky;
    let s = '';
    // Línea de costa aproximada (oeste → este), solo como referencia de situación
    const COSTA = [[-5.30, 36.24], [-5.272, 36.295], [-5.235, 36.345], [-5.20, 36.385], [-5.15, 36.418], [-5.08, 36.445], [-5.02, 36.465], [-4.953, 36.483], [-4.885, 36.503], [-4.82, 36.50], [-4.744, 36.484], [-4.68, 36.497], [-4.622, 36.533], [-4.585, 36.562], [-4.53, 36.582], [-4.50, 36.608], [-4.465, 36.645], [-4.44, 36.67], [-4.42, 36.712], [-4.39, 36.719], [-4.34, 36.721], [-4.275, 36.712], [-4.19, 36.717], [-4.093, 36.737], [-4.03, 36.741], [-3.95, 36.735], [-3.875, 36.746], [-3.82, 36.752], [-3.76, 36.738], [-3.69, 36.733], [-3.60, 36.72]];
    const costa = COSTA.map(([lng, lat]) => X(lng).toFixed(1) + ' ' + Y(lat).toFixed(1));
    s += '<defs><clipPath id="st-clip"><rect x="1" y="1" width="868" height="518"/></clipPath>' +
      '<pattern id="st-olas" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v10" stroke="rgba(30,184,201,.28)" stroke-width="1"/></pattern></defs>';
    s += '<g clip-path="url(#st-clip)">';
    s += '<path class="st-mar-area" d="M' + costa.join(' L') + ' L930 560 L40 560Z"/>';
    s += '<path class="st-costa" d="M' + costa.join(' L') + '"/>';
    s += '</g>';
    // Marco y retícula de coordenadas
    s += '<rect class="st-marco" x="1" y="1" width="868" height="518"/>';
    for (let lat = 36.4; lat <= 37.05; lat += 0.2) { const y = Y(lat); s += '<path class="st-tick" d="M1 ' + y.toFixed(1) + 'h10 M859 ' + y.toFixed(1) + 'h10"/><text class="st-coord" x="16" y="' + (y + 4).toFixed(1) + '">' + lat.toFixed(1).replace('.', ',') + '° N</text>'; }
    for (let lng = -5.4; lng <= -3.75; lng += 0.4) { const x = X(lng); s += '<path class="st-tick" d="M' + x.toFixed(1) + ' 1v10 M' + x.toFixed(1) + ' 509v10"/><text class="st-coord" x="' + x.toFixed(1) + '" y="24" text-anchor="middle">' + Math.abs(lng).toFixed(1).replace('.', ',') + '° O</text>'; }
    s += '<text class="st-flecha-t" x="96" y="112">Toda la provincia de Málaga</text>';
    s += '<path class="st-flecha" d="M838 128h22 M854 122l6 6-6 6 M44 250H22 M28 244l-6 6 6 6"/>';
    s += '<text class="st-flecha-t" x="852" y="112" text-anchor="end">Y provincias cercanas</text>';
    s += '<text class="st-mar" x="560" y="430" text-anchor="middle">Mar Mediterráneo</text>';
    // En móvil el plano se ve a un tercio de su tamaño y los 19 nombres no se leerían:
    // solo se rotulan seis zonas de referencia, en grande (la lista completa está en la tabla).
    const MOVIL = { 'Málaga capital': [0, -22, 'middle'], Marbella: [0, -20, 'middle'], Estepona: [-14, 6, 'end'], Fuengirola: [14, 24, 'start'], Nerja: [0, 46, 'middle'], Antequera: [16, 10, 'start'] };
    ZONAS.forEach((z) => {
      const x = X(z.lng), y = Y(z.lat);
      s += '<circle class="st-punto' + (z.cap ? ' st-punto--cap' : '') + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (z.cap ? 7 : 5) + '"/>';
      s += '<text class="st-nom" x="' + (x + z.dx).toFixed(1) + '" y="' + (y + z.dy).toFixed(1) + '" text-anchor="' + z.a + '">' + esc(z.n) + '</text>';
      const m = MOVIL[z.n];
      if (m) s += '<text class="st-movil" x="' + (x + m[0]).toFixed(1) + '" y="' + (y + m[1]).toFixed(1) + '" text-anchor="' + m[2] + '">' + esc(z.n) + '</text>';
    });
    svg.insertAdjacentHTML('beforeend', s);
  }

  /* =========================================================
     Formularios → WhatsApp o email (sin backend)
     ========================================================= */
  const MSG = {
    nombre: 'Escribe tu nombre para que sepamos cómo dirigirnos a ti.',
    telefono: 'Añade un teléfono de al menos 9 cifras (por ejemplo, 612 345 678) para poder llamarte.',
    tipo: 'Elige qué necesitas: así llevamos lo necesario a la visita.',
    zona: 'Elige la zona. Si no aparece, elige «Otra zona de la provincia de Málaga».',
    mensaje: 'Cuéntanos un poco más (al menos 10 caracteres): qué quieres hacer y medidas aproximadas.',
    oficio: 'Elige tu oficio en la lista.',
    experiencia: 'Elige cuánto tiempo llevas en el oficio.'
  };
  function validar(campo) {
    const v = (campo.value || '').trim();
    if (!campo.required && !v) return '';
    switch (campo.name) {
      case 'nombre': return v.length >= 2 ? '' : MSG.nombre;
      case 'telefono': return (/^[+\d][\d\s().-]*$/.test(v) && v.replace(/\D/g, '').length >= 9) ? '' : MSG.telefono;
      case 'mensaje': return v.length >= 10 ? '' : MSG.mensaje;
      default: return v ? '' : (MSG[campo.name] || 'Completa este campo para continuar.');
    }
  }
  function mostrarError(campo, txt) {
    const id = campo.id + '-err';
    let err = document.getElementById(id);
    const desc = (campo.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
    if (txt) {
      if (!err) {
        err = document.createElement('p'); err.className = 'field__err'; err.id = id;
        const ancla = campo.parentElement.querySelector('.hint') || campo;
        ancla.insertAdjacentElement('afterend', err);
      }
      err.textContent = txt;
      campo.setAttribute('aria-invalid', 'true');
      if (desc.indexOf(id) === -1) { desc.push(id); campo.setAttribute('aria-describedby', desc.join(' ')); }
    } else {
      if (err) err.remove();
      campo.removeAttribute('aria-invalid');
      const d = desc.filter((x) => x !== id);
      if (d.length) campo.setAttribute('aria-describedby', d.join(' ')); else campo.removeAttribute('aria-describedby');
    }
  }
  function initForms() {
    $$('form[data-form]').forEach((form) => {
      const campos = $$('input[required], select[required], textarea[required], textarea, input[name="telefono"]', form).filter((c, i, a) => a.indexOf(c) === i && c.type !== 'radio');
      campos.forEach((c) => {
        // Se valida al salir del campo, pero no si solo se ha pasado por él sin escribir
        c.addEventListener('blur', () => { if (c.dataset.tocado || c.value.trim()) mostrarError(c, validar(c)); });
        const limpiar = () => { c.dataset.tocado = '1'; if (c.getAttribute('aria-invalid') === 'true' && !validar(c)) mostrarError(c, ''); };
        c.addEventListener('input', limpiar); c.addEventListener('change', limpiar);
      });
      const estado = $('.form__estado', form);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const via = (e.submitter && e.submitter.value) || 'wa';
        let primero = null, nErr = 0;
        campos.forEach((c) => { const t = validar(c); mostrarError(c, t); if (t) { nErr++; if (!primero) primero = c; } });
        if (primero) {
          estado.style.color = '';
          estado.textContent = nErr === 1 ? 'Falta un dato: revisa el campo marcado.' : 'Faltan ' + nErr + ' datos: revisa los campos marcados.';
          estado.classList.add('form__estado--error');
          // Lleva al primer campo con error y lo deja a la vista (con su etiqueta, no bajo la cabecera)
          primero.focus({ preventScroll: true });
          primero.scrollIntoView({ block: 'center', behavior: RM.matches ? 'auto' : 'smooth' });
          return;
        }
        estado.classList.remove('form__estado--error');
        const d = (n) => { const el = form.elements[n]; return el ? (el.value || '').trim() : ''; };
        let asunto, cuerpo;
        if (form.dataset.form === 'trabaja') {
          asunto = 'Trabajar con Aquareforma: ' + d('oficio');
          cuerpo = 'Hola Diego, quiero trabajar con Aquareforma.\n- Nombre: ' + d('nombre') + '\n- Oficio: ' + d('oficio') + '\n- Experiencia: ' + d('experiencia') + '\n- Zona: ' + d('zona') + '\n- Teléfono: ' + d('telefono') + (d('mensaje') ? '\n- Obras que he hecho: ' + d('mensaje') : '');
        } else {
          const via2 = $('input[name="via"]:checked', form);
          asunto = 'Presupuesto: ' + d('tipo') + ' en ' + d('zona');
          cuerpo = 'Hola Diego, te escribo desde la web de Aquareforma.\n- Nombre: ' + d('nombre') + '\n- Teléfono: ' + d('telefono') + '\n- Necesito: ' + d('tipo') + '\n- Zona: ' + d('zona') + '\n- Prefiero que me contactéis por: ' + (via2 ? via2.value : 'Llamada') + '\n- Mi obra: ' + d('mensaje');
        }
        let url;
        if (via === 'mail') {
          url = mailURL(asunto, cuerpo);
          form.dataset.ultimoEnvio = url;
          estado.innerHTML = 'Se ha abierto tu correo con el mensaje escrito. Si no se ha abierto, escríbenos a <a href="mailto:' + EMAIL + '">' + EMAIL + '</a>.';
          window.location.href = url;
        } else {
          url = waURL(cuerpo);
          form.dataset.ultimoEnvio = url;
          estado.innerHTML = 'Listo: se ha abierto WhatsApp con tu mensaje. Si no se ha abierto, <a href="' + esc(url) + '" target="_blank" rel="noopener">pulsa aquí para abrirlo</a>.';
          window.open(url, '_blank', 'noopener');
        }
      });
    });
  }

  /* =========================================================
     Arranque
     ========================================================= */
  function init() {
    pintarPrecios();
    rellenarZonas();
    initMenu();
    initStage();
    initFichas();
    initTipos();
    initComparador();
    initSimulador();
    initGantt();
    initSituacion();
    initForms();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
