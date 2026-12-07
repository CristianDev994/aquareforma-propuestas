# Propuesta 1 — "Bajo el agua"

- **Carpeta:** `propuestas/01-bajo-el-agua/` · `<html lang="es" data-propuesta="1">`
- **Por qué:** es el estilo que más le gustó a Diego (A · Fondo de piscina, "me encanta") y el origen de sus colores. Lleva la marca a su esencia: Aqua.

## Idea
La web es una inmersión. El logo de Diego es una gota con una casa arriba y olas abajo: la página juega con esa línea de agua. Arriba, el fondo de una piscina iluminada por el sol; al bajar, cruzas la superficie y aparece la casa (reformas); el agua vuelve cuando se habla de piscinas. Agua y casa, alternando, como en el logo.

## Elemento firma (aquí va toda la audacia)
**Hero WebGL a pantalla completa: el fondo de una piscina visto desde arriba, con cáusticas de luz en movimiento sobre gresite.**
- Shader de fragmento procedural (three.js con un plano a pantalla completa y `ShaderMaterial`, o WebGL puro): red de cáusticas animada, mosaico de gresite (teselas cuadradas pequeñas con juntas y ligera variación de tono dentro de la paleta), viñeteado de profundidad, rayos de luz suaves. Nada de texturas descargadas: todo procedural.
- Interacción: el puntero (y el dedo en móvil) deja ondas en el agua que deforman las cáusticas y el mosaico (ondas concéntricas calculadas en el shader a partir de los últimos N toques con su tiempo, o una simulación de altura en ping-pong si lo ves estable).
- El titular y los CTAs flotan "bajo el agua" con una refracción sutil (que siga siendo perfectamente legible).
- Al hacer scroll, la **línea de flotación** sube por la pantalla: transición donde la superficie del agua (con brillo y ondulación) separa la parte sumergida de la parte "seca". Reutiliza esa línea de agua como separador entre secciones agua ↔ casa.
- Con `prefers-reduced-motion` o sin WebGL: un fotograma estático del mismo shader (o un SVG/CSS de cáusticas) sin animación.

## Recursos de oficio que dan identidad (úsalos con medida)
- **Marcas de profundidad** como las pintadas en el borde de una piscina ("1,20 m", "2,00 m"): un indicador lateral de profundidad que avanza con el scroll y sirve de navegación entre secciones.
- **Corcheras** (cuerdas de calles de natación con flotadores) como separadores puntuales o para dividir servicios en "calles".
- **Albardilla / coronación** (el borde de piedra de la piscina) como borde de la cabecera o del pie.

## Secciones (orden sugerido)
1. Hero bajo el agua: "Reformas de viviendas y piscinas en Málaga" + promesa "Tu proyecto entregado a tiempo" + "Escríbenos por WhatsApp" + "Llamar".
2. Cruce de la superficie → la casa: reformas (baños y cocinas, integrales, albañilería, pladur y pintura, fontanería y electricidad, impermeabilizaciones y exteriores, extras).
3. De vuelta al agua: piscinas (hormigón proyectado, desbordante, cascada o fuentes, playa o solárium; mantenimiento y reparación; plan por cuota "próximamente").
4. Obras + antes y después (comparador con el tirador en forma de gota).
5. Método: 12 pasos como un descenso por profundidades; plazos reales.
6. Por qué Aquareforma: 3 razones, "Si hay retraso, te avisamos antes de que preguntes", "Nunca dejamos una obra a medias", garantía 2 años, papeles en regla, formas de pago.
7. Zonas.
8. Diego y el equipo (huecos de foto/vídeo bien diseñados) + "Hacer los trabajos con excelencia".
9. Preguntas frecuentes · Trabaja con nosotros · Contacto (cierre: "Tu primer chapuzón empieza con una visita").

## Dirección visual
- Paleta: degradado de profundidad de la paleta base (Espuma → Turquesa → Piscina → Abismo) como sistema: las secciones "agua" van en azules con texto claro; las "secas" en blanco gresite con texto Abismo. Un acento cálido de sol (amarillo luz) solo para el CTA principal, si lo justificas.
- Tipografía: una grotesca con carácter y ejes variables (p. ej. Bricolage Grotesque o similar) — cercana pero precisa; numerales tipo "marca de profundidad" para cifras.
- Imágenes: piscinas y detalles de agua para las secciones agua; baños, cocinas, interiores y obra para las secas.

## Lo que la diferencia de las otras 4
Es la más sensorial e inmersiva: el agua es la interfaz. No tiene mapa interactivo protagonista, ni configurador 3D, ni simulador complejo (como mucho, rangos de precio orientativos en tarjetas).

## Criterios de aceptación
- El hero WebGL se ve espectacular a 1440 px y funciona en móvil (DPR limitado, menos teselas o menos iteraciones si hace falta), con ondas al tocar.
- La transición de la línea de flotación es fluida y no tapa contenido.
- Todo el contenido obligatorio del brief común está presente y es exacto.
- QA sin errores en escritorio, móvil y `--reduced-motion`.
