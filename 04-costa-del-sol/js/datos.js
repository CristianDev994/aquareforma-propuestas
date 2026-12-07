/* =====================================================================
   Aquareforma · Propuesta 4 «Costa del Sol» — DATOS
   Todo lo que Diego puede querer cambiar está aquí: precios, zonas,
   trabajos típicos por zona, parejas de antes/después y textos de los
   mensajes de WhatsApp. (Los textos en inglés están en js/i18n-en.js.)
   ===================================================================== */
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
    }
  };

  // Tamaños de referencia para los rangos que se muestran sin simulador
  // (baño de 4,5–5 m² → 4.500–9.000 €; cocina de 7,5–8 m² → 6.000–15.000 €; piscina de 8 × 4 m).
  const REFERENCIA = { banoM2: [4.5, 5], cocinaM2: [7.5, 8], piscinaLargo: 8, piscinaAncho: 4 };

  // Qué precios se enseñan y dónde (el orden es el de la tabla)
  const TABLA_PRECIOS = ['bano', 'ducha', 'cocina', 'integral', 'pintura', 'pladur', 'techo', 'porcelanico', 'tarima', 'impermeab', 'cesped', 'clima'];
  const PRECIOS_PISCINA = ['piscina', 'gresite', 'fugas', 'puestaPunto'];

  // ZONAS: las 19 con nombre (coordenadas aproximadas del brief). El grupo decide los «trabajos típicos».
  const ZONAS = [
    { id: 'manilva',        nombre: 'Manilva',               lat: 36.3765, lng: -5.2502, grupo: 'occidental' },
    { id: 'estepona',       nombre: 'Estepona',              lat: 36.4276, lng: -5.1463, grupo: 'occidental' },
    { id: 'benahavis',      nombre: 'Benahavís',             lat: 36.5233, lng: -5.0457, grupo: 'occidental' },
    { id: 'marbella',       nombre: 'Marbella',              lat: 36.5101, lng: -4.8825, grupo: 'occidental' },
    { id: 'mijas',          nombre: 'Mijas',                 lat: 36.5960, lng: -4.6373, grupo: 'occidental' },
    { id: 'fuengirola',     nombre: 'Fuengirola',            lat: 36.5397, lng: -4.6247, grupo: 'occidental' },
    { id: 'benalmadena',    nombre: 'Benalmádena',           lat: 36.5988, lng: -4.5167, grupo: 'occidental' },
    { id: 'torremolinos',   nombre: 'Torremolinos',          lat: 36.6218, lng: -4.4997, grupo: 'occidental' },
    { id: 'malaga',         nombre: 'Málaga',                lat: 36.7213, lng: -4.4214, grupo: 'malaga' },
    { id: 'rincon',         nombre: 'Rincón de la Victoria', lat: 36.7177, lng: -4.2753, grupo: 'oriental' },
    { id: 'velez',          nombre: 'Vélez-Málaga',          lat: 36.7808, lng: -4.1003, grupo: 'oriental' },
    { id: 'torredelmar',    nombre: 'Torre del Mar',         lat: 36.7417, lng: -4.0919, grupo: 'oriental' },
    { id: 'nerja',          nombre: 'Nerja',                 lat: 36.7581, lng: -3.8743, grupo: 'oriental' },
    { id: 'alhaurintorre',  nombre: 'Alhaurín de la Torre',  lat: 36.6635, lng: -4.5617, grupo: 'interior' },
    { id: 'alhauringrande', nombre: 'Alhaurín el Grande',    lat: 36.6412, lng: -4.6870, grupo: 'interior' },
    { id: 'coin',           nombre: 'Coín',                  lat: 36.6595, lng: -4.7564, grupo: 'interior' },
    { id: 'cartama',        nombre: 'Cártama',               lat: 36.7111, lng: -4.6311, grupo: 'interior' },
    { id: 'alora',          nombre: 'Álora',                 lat: 36.8236, lng: -4.7029, grupo: 'interior' },
    { id: 'antequera',      nombre: 'Antequera',             lat: 37.0194, lng: -4.5612, grupo: 'interior' }
  ];

  // NOMBRES EN EL MAPA: se colocan en este orden y sin pisarse (si no caben todos, se quedan los primeros;
  // al acercar el mapa aparecen los demás). Lados preferidos: r derecha · l izquierda · t arriba · b abajo.
  const ROTULOS = {
    orden: ['malaga', 'marbella', 'nerja', 'antequera', 'estepona', 'fuengirola', 'torremolinos', 'velez', 'benalmadena', 'mijas',
      'rincon', 'torredelmar', 'alora', 'coin', 'cartama', 'alhauringrande', 'alhaurintorre', 'benahavis', 'manilva'],
    lados: {
      manilva: ['l', 'b', 'r', 't'], estepona: ['b', 'l', 'r', 't'], benahavis: ['t', 'l', 'r', 'b'], marbella: ['b', 'r', 't', 'l'],
      mijas: ['l', 't', 'b', 'r'], fuengirola: ['b', 'r', 'l', 't'], benalmadena: ['r', 'b', 'l', 't'], torremolinos: ['r', 'b', 't', 'l'],
      malaga: ['t', 'r', 'l', 'b'], rincon: ['b', 't', 'r', 'l'], velez: ['t', 'r', 'l', 'b'], torredelmar: ['b', 'r', 'l', 't'],
      nerja: ['b', 't', 'r', 'l'], alhaurintorre: ['t', 'r', 'l', 'b'], alhauringrande: ['l', 'b', 't', 'r'], coin: ['l', 't', 'b', 'r'],
      cartama: ['t', 'l', 'r', 'b'], alora: ['r', 'l', 't', 'b'], antequera: ['r', 'l', 't', 'b']
    }
  };

  // FOTOS DE LOS LUGARES para el panel de zona (Unsplash, vistas de ejemplo de la zona o de su comarca).
  // Cuando haya obras reales en cada zona, se pueden poner aquí sus fotos (id de Unsplash o cambiar la URL en main.js).
  // pos (opcional): qué parte de la foto se ve cuando se recorta, como en CSS object-position ('50% 45%' = un poco por encima del centro).
  const FOTOS_LUGAR = {
    defecto:    { id: '1512753360435-329c4535a9a7', alt: 'Puerto de Málaga al atardecer' },
    malaga:     { id: '1738680980399-9f369130b359', alt: 'Plaza de toros de La Malagueta, la playa y el mar, en Málaga' },
    marbella:   { id: '1770929356217-cc70b66b30c2', alt: 'Puerto deportivo con La Concha al fondo, en Marbella', pos: '50% 45%' },
    fuengirola: { id: '1686058858158-63c5e49fdf21', alt: 'Paseo marítimo con palmeras en Fuengirola' },
    nerja:      { id: '1625396806699-0268fa6f18dc', alt: 'Costa de Nerja con palmeras y playa' },
    occidental: { id: '1618055403426-0c4e16c6fde3', alt: 'Casas blancas en una ladera mediterránea', pos: '50% 75%' },
    oriental:   { id: '1591644214396-868e30366ba9', alt: 'Calle andaluza de casas encaladas' },
    interior:   { id: '1622015663319-e97e697503ee', alt: 'Vivienda blanca de formas curvas con jardín' },
    provincia:  { id: '1618055403426-0c4e16c6fde3', alt: 'Casas blancas en una ladera mediterránea', pos: '50% 75%' },
    cercana:    { id: '1512753360435-329c4535a9a7', alt: 'Puerto de Málaga al atardecer' }
  };

  // Grupos de zonas: descripción del tipo de vivienda y trabajos típicos (solo servicios reales de Aquareforma)
  const GRUPOS = {
    occidental: {
      nombre: 'Costa del Sol occidental',
      desc: 'Villas, urbanizaciones y apartamentos, muchos con piscina propia o comunitaria.',
      trabajos: [
        'Piscinas nuevas: desbordantes, con playa o solárium',
        'Renovación de gresite y reparación de fugas',
        'Impermeabilización de terrazas y cubiertas',
        'Reformas de baños y cocinas, también baños adaptados',
        'Reformas integrales con un responsable de obra fijo'
      ]
    },
    malaga: {
      nombre: 'Málaga capital',
      desc: 'Pisos, áticos, locales y comunidades de propietarios.',
      trabajos: [
        'Reformas de baños y cocinas',
        'Reformas integrales de pisos',
        'Reforma de locales',
        'Pladur, falsos techos y pintura',
        'Fachadas e impermeabilizaciones para comunidades'
      ]
    },
    oriental: {
      nombre: 'Axarquía y costa oriental',
      desc: 'Casas de pueblo, adosados y chalets con terrazas que miran al mar.',
      trabajos: [
        'Construcción y reparación de piscinas',
        'Impermeabilización de terrazas y cubiertas',
        'Porches, terrazas y muros',
        'Reformas de baños y cocinas',
        'Arreglo de grietas y humedades'
      ]
    },
    interior: {
      nombre: 'Guadalhorce e interior',
      desc: 'Casas con parcela, chalets y obra nueva.',
      trabajos: [
        'Piscinas de hormigón proyectado',
        'Ampliaciones, muros y cerramientos',
        'Césped artificial, jardinería y riego',
        'Reformas integrales',
        'Obra nueva'
      ]
    }
  };

  // ANTES Y DESPUÉS — FOTOS DE EJEMPLO (Unsplash). Sustituir por parejas reales de Diego
  // (mismo punto de vista y misma altura). Solo hay que cambiar el id de la foto y el alt.
  const PARES = {
    bano: {
      antes:   { id: '1630840450974-7c7ddad8bdfe', alt: 'Antes: baño antiguo con azulejos azules' },
      despues: { id: '1771372012124-f7696f374a5a', alt: 'Después: baño reformado con bañera exenta, doble lavabo y ducha' }
    },
    cocina: {
      antes:   { id: '1699615823047-700ca5e2bab4', alt: 'Antes: cocina antigua con muebles de madera' },
      despues: { id: '1628745277866-0c4468030a81', alt: 'Después: cocina blanca sin tiradores con encimera clara' }
    }
  };

  // Textos que genera el JavaScript (versión española)
  const TEXTOS = {
    titulo: 'Aquareforma | Reformas y piscinas en Málaga y la Costa del Sol',
    descripcion: 'Reformas de viviendas y piscinas en toda la provincia de Málaga, de Manilva a Nerja y hasta Antequera. Presupuesto gratis y por escrito en 24–48 h, garantía de 2 años. Escríbenos por WhatsApp.',
    cta: {
      wa: 'Escríbenos por WhatsApp',
      waDesde: 'Escribir por WhatsApp desde {zona}',
      llamar: 'Llamar a Diego',
      verTodo: 'Ver toda la provincia'
    },
    panel: {
      pre: 'Reformas y piscinas en',
      sub: 'Trabajos típicos',
      nota: 'Visita y medición sin compromiso. Presupuesto por escrito en 24–48 h.',
      defGrupo: 'Cobertura',
      defTitulo: 'Toda la provincia de Málaga',
      defDesc: 'Tenemos 19 zonas con nombre, pero vamos a cualquier punto de la provincia. Y si estás en una provincia cercana, pregúntanos.',
      defLista: [
        'Visita y medición sin compromiso',
        'Presupuesto detallado por escrito en 24–48 h',
        'Te contestamos en el momento (L–S, 8–18 h)',
        'Urgencias en horario de trabajo'
      ],
      defPista: 'Elige una gota en el mapa o tu zona en la lista.',
      provGrupo: 'Cobertura',
      provTitulo: 'Otro sitio de la provincia',
      provDesc: 'Vamos a cualquier punto de la provincia de Málaga. Dinos el pueblo y organizamos la visita.',
      cercGrupo: 'Fuera de la provincia',
      cercTitulo: 'Una provincia cercana',
      cercDesc: 'También nos desplazamos a provincias cercanas. Cuéntanos dónde es la obra y lo vemos contigo.'
    },
    mapa: {
      acercar: 'Acercar',
      alejar: 'Alejar',
      atribucion: '&copy; <a href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</a>',
      mar: 'Mar Mediterráneo',
      provincia: 'Toda la provincia de Málaga',
      error: 'No se ha podido cargar el mapa. Elige tu zona en la lista.'
    },
    lugar: { provincia: 'la provincia de Málaga', cercana: 'una provincia cercana a Málaga' },
    enPre: ' en ',
    costa: 'en la Costa del Sol',
    wa: {
      general: 'Hola, Diego. Te escribo desde la web de Aquareforma. Quiero pedir presupuesto.',
      generalZona: 'Hola, Diego. Tengo una obra en {lugar} y quiero pedir presupuesto.',
      particular: 'Hola, Diego. Quiero reformar mi casa{enLugar} y me gustaría pedir presupuesto.',
      extranjero: 'Hola, Diego. Tengo una vivienda {enLugarOCosta} y necesito ayuda con una obra.',
      comunidad: 'Hola, Diego. Escribo de parte de una comunidad de propietarios{enLugar}. Necesitamos presupuesto.',
      local: 'Hola, Diego. Necesito presupuesto para reformar un local{enLugar}.',
      constructora: 'Hola, Diego. Escribo de parte de una constructora o promotora y queremos hablar contigo de una obra{enLugar}.',
      plan: 'Hola, Diego. Quiero información del plan de mantenimiento.',
      planZona: 'Hola, Diego. Quiero información del plan de mantenimiento. Mi piscina está en {lugar}.',
      duda: 'Hola, Diego. Tengo una pregunta: '
    },
    horario: {
      abierto: 'Ahora estamos en horario: te contestamos en el momento.',
      hoy: 'Ahora estamos fuera de horario. Escríbenos y te contestamos hoy desde las 8:00.',
      manana: 'Ahora estamos fuera de horario. Escríbenos y te contestamos mañana desde las 8:00.',
      lunes: 'Ahora estamos fuera de horario. Escríbenos y te contestamos el lunes desde las 8:00.'
    },
    precios: {
      desde: 'desde {n}',
      piscina: 'Piscina de hormigón proyectado de {l} × {a} m',
      refBano: 'para un baño de {a}–{b} m²',
      refCocina: 'para una cocina de {a}–{b} m²'
    },
    comparador: { valor: '{a} % antes, {d} % después' },
    form: {
      err: {
        nombre: 'Escribe tu nombre.',
        telefono: 'Escribe un teléfono para poder llamarte.',
        telefonoMal: 'Revisa el teléfono: tiene que tener al menos 9 cifras.',
        zonaSelect: 'Elige la zona de la obra.',
        tipo: 'Elige qué necesitas.',
        oficio: 'Elige tu oficio.',
        experiencia: 'Elige cuánta experiencia tienes.',
        zonaTexto: 'Escribe dónde vives.'
      },
      okWa: 'Hemos abierto WhatsApp con tu mensaje. Si no se abre, llámanos al 698 930 488.',
      okMail: 'Hemos abierto tu correo con el mensaje. Si no se abre, escríbenos a dwvg2025@hotmail.com.',
      revisa: 'Revisa los campos marcados.',
      contacto: {
        saludo: 'Hola, Diego. Soy {nombre}. Te escribo desde la web.',
        zona: 'Zona de la obra: {v}',
        tipo: 'Lo que necesito: {v}',
        detalles: 'Detalles: {v}',
        tel: 'Mi teléfono: {v}',
        guiaPiscina: 'Me gustaría recibir la guía de mantenimiento de piscina.',
        guiaCasa: 'Me gustaría recibir la guía de mantenimiento de la casa.',
        asunto: 'Presupuesto: {tipo} en {zona}'
      },
      trabaja: {
        saludo: 'Hola, Diego. Me llamo {nombre} y quiero trabajar con Aquareforma.',
        oficio: 'Oficio: {v}',
        experiencia: 'Experiencia: {v}',
        zona: 'Vivo en: {v}',
        tel: 'Teléfono: {v}',
        mensaje: 'Sobre mí: {v}',
        asunto: 'Quiero trabajar con vosotros: {v}'
      }
    }
  };

  window.AQF_DATOS = { PRECIOS, REFERENCIA, TABLA_PRECIOS, PRECIOS_PISCINA, ZONAS, ROTULOS, FOTOS_LUGAR, GRUPOS, PARES, TEXTOS };
})();
