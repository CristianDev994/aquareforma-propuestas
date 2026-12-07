# Propuesta 2 — "Antes y después"

- **Carpeta:** `propuestas/02-antes-y-despues/` · `<html lang="es" data-propuesta="2">`
- **Por qué:** el otro estilo que a Diego le encantó (D · Antes y después). Su objetivo n.º 1 es enseñar sus obras y tiene muchas fotos buenas. Aquí la prueba es el diseño.

## Idea
Una web-escaparate de transformaciones. Todo gira alrededor de un gesto: arrastrar y ver el cambio. Las obras hablan; el texto acompaña. Ritmo editorial, fotografía grande, mucho aire.

## Elemento firma
**Hero = comparador antes/después a pantalla completa, con tipografía que también se transforma.**
- Una imagen dividida por una línea vertical que se arrastra (ratón, táctil y teclado con flechas; `role="slider"` con `aria-valuenow`). El tirador es la gota del logo.
- El titular cambia con el tirador usando una fuente variable con ejes de anchura y peso (p. ej. "Anybody" o "Archivo" de Google Fonts): en el lado "antes" la palabra está estrecha, fina y gris polvo; en el "después", ancha, firme y en azul piscina. Texto real: "Tu casa, sin sorpresas." (o una variación con el mismo sentido).
- Al cargar, un barrido suave de demostración (una vez; nada con `prefers-reduced-motion`).
- Sin parejas reales todavía: para el ejemplo puedes generar el "antes" a partir de la misma foto con filtros CSS/SVG (desaturar, oscurecer, grano, manchas de humedad) o combinar una foto de "estado previo" con una de "acabado"; etiqueta siempre "Obra de ejemplo". Deja preparado el sistema para parejas reales (atributos `data-antes` / `data-despues`).

## Segundo momento: "Una obra, paso a paso"
Sección fijada (pin) donde el scroll avanza por las fases de un baño: estado inicial → demolición → instalaciones → impermeabilización y alicatado → acabado. Las imágenes se suceden con un barrido, una línea de tiempo muestra el plazo real ("1–2 semanas") y los pasos del método que tocan en cada fase (calendario con fechas, responsable fijo, fotos de seguimiento, limpieza final, revisión final). Si lo prefieres, hazlo con una piscina (unas 6 semanas). Etiqueta "Obra de ejemplo".

## Recurso de copy: "El antes y el después de hacer una reforma"
Comparativa a dos columnas, honesta y directa, basada en lo que Diego dijo:
- Nadie te avisa de los retrasos → Te avisamos antes de que preguntes.
- Presupuestos vagos → Presupuesto detallado por escrito, gratis, en 24–48 h.
- Obras que se quedan a medias → Nunca dejamos una obra a medias.
- Nadie contesta cuando hay un problema → Contestamos en el momento y acudimos a las reclamaciones cuanto antes.
- Sin papeles → Contrato, factura con IVA, seguro de responsabilidad civil y prevención de riesgos.
- Sin garantía → 2 años por escrito.

## Secciones (orden sugerido)
Hero comparador · Galería de obras filtrable (Baños, Cocinas, Piscinas, Exteriores, Integrales, Albañilería) con lightbox y conmutador antes/después donde haya pareja · Una obra paso a paso · Servicios (los 8 + extras, con descripciones técnicas breves) · Piscinas (tipos, mantenimiento, plan "próximamente") · El antes y el después de hacer una reforma · Método (12 pasos) · Diego y el equipo (huecos de foto/vídeo: "time-lapse de obra", "vídeo de cliente" como huecos preparados) · Zonas · Preguntas frecuentes · Trabaja con nosotros · Contacto.

## Dirección visual
- Fondo claro de galería (blanco gresite frío, nunca crema). El "antes" usa grises polvorientos desaturados; el "después", la paleta base de piscina. Ese contraste es el sistema de color de toda la web.
- Tipografía: la fuente variable del titular para los momentos de transformación + una sans de lectura limpia y sobria para el texto.
- Maquetación editorial asimétrica, fotos grandes, pies de foto técnicos (qué se hizo: "Alicatado porcelánico 60 × 120, plato de ducha extraplano, mampara fija").

## Lo que la diferencia
Es la más fotográfica y probatoria. Sin 3D, sin mapa protagonista, sin configurador. Movimiento solo cuando el usuario arrastra o hace scroll.

## Criterios de aceptación
- El comparador del hero funciona con ratón, táctil y teclado, y la tipografía responde al tirador de forma fluida.
- La sección fijada funciona en escritorio y tiene una versión móvil cómoda (sin pin si no encaja).
- Galería filtrable + lightbox accesibles.
- QA sin errores en escritorio, móvil y `--reduced-motion`.
