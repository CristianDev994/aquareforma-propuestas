# Propuesta 4 — "Costa del Sol"

- **Carpeta:** `propuestas/04-costa-del-sol/` · `<html lang="es" data-propuesta="4">`
- **Por qué:** Diego quiere captar clientes extranjeros (objetivo n.º 3), trabaja en 19 zonas de la provincia y le pareció bien "Costa luminosa" (B). Esta es la propuesta más orientada a conseguir llamadas y WhatsApp de toda la costa.

## Idea
Luz mediterránea, cal blanca, mar y sol. Una web clara, cálida y muy práctica: dónde trabajamos, qué hacemos en tu tipo de casa y cómo escribirnos ahora mismo. Pensada para el vecino de Málaga y para el residente extranjero.

## Elemento firma
**Mapa interactivo de la provincia de Málaga como corazón de la web.**
- Leaflet 1.9.4 con teselas claras (p. ej. CARTO Voyager o Positron, con su atribución) teñidas hacia la paleta con un filtro CSS sutil, o un mapa propio bien dibujado si lo ves mejor. Marcadores con forma de gota para las 19 zonas (coordenadas en el brief común), un halo para "toda la provincia" y una indicación de "provincias cercanas".
- Al elegir una zona: panel con "Reformas y piscinas en Marbella", los trabajos típicos (de la lista real de servicios) y un botón **"Escribir por WhatsApp desde Marbella"** que abre WhatsApp con un mensaje prellenado que nombra la zona.
- Versión accesible y SEO: la lista de zonas como texto/botones enlazados al mapa. En móvil, el mapa no debe atrapar el scroll (activar con un toque o con dos dedos).

## Segundo elemento: bilingüe ES / EN
- Selector de idioma ES | EN que traduce todo el texto visible (diccionario en JS con `data-i18n`), cambia `<html lang>`, recuerda la elección (localStorage) y también compone los mensajes de WhatsApp en el idioma elegido.
- Honestidad: Diego atiende en español. En inglés, una nota clara y amable: "We speak Spanish. Message us on WhatsApp in English — short messages work great." (o equivalente sin prometer más). La versión EN es opcional para Diego: debe ser fácil de quitar.

## Por tipo de cliente
Bloque "¿Quién eres?" con rutas para: Particulares · Residentes extranjeros (villas, piscinas, baños adaptados para mayores, mantenimiento) · Comunidades de propietarios (fachadas, impermeabilizaciones, piscinas) · Locales y empresas (reforma de locales) · Constructoras y promotoras (albañilería, piscinas, obra nueva). Cada ruta enlaza a servicios reales y a un WhatsApp con mensaje adecuado.

## Conversión
Barra fija inferior en móvil (Llamar · WhatsApp) — sube el navegador de propuestas con `--propnav-bottom`; botón flotante de WhatsApp en escritorio; "Te contestamos en el momento (L–S, 8–18 h)"; presupuesto gratis en 24–48 h; plan de mantenimiento de piscinas por cuota "próximamente — apúntate" (abre WhatsApp con "Quiero información del plan de mantenimiento").

## Secciones (orden sugerido)
Hero luminoso (foto de villa/piscina con mar; titular y promesa; WhatsApp grande) · Servicios (los 8 + extras) · ¿Quién eres? · Mapa de zonas · Piscinas (tipos, mantenimiento, plan próximamente) · Obras + antes/después · Método (12 pasos, compacto) · Por qué Aquareforma + garantías + pagos · Diego y el equipo · Preguntas frecuentes (acordeón) · Trabaja con nosotros · Contacto.

## Dirección visual
- Blanco cal frío + azul mar/turquesa de la paleta base + un amarillo sol como acento cálido. Un patrón de azulejo andaluz (dibujado en SVG, en tonos de la paleta) usado **una sola vez** como banda o fondo de una sección.
- Tipografía cálida y humana, distinta de las otras propuestas: una serif suave de bajo contraste o una sans humanista redondeada para títulos + una sans de lectura.
- Fotografía con luz de sol: villas blancas, terrazas, piscinas con vistas, Málaga.

## Lo que la diferencia
Es la más práctica y comercial: mapa, bilingüe, rutas por tipo de cliente y conversión en móvil. Sin 3D.

## Criterios de aceptación
- Mapa con las 19 zonas, panel por zona y WhatsApp prellenado con la zona; teclado y lista alternativa.
- ES/EN completo (sin textos sueltos sin traducir) y persistente.
- Barra móvil fija sin tapar contenido ni el navegador de propuestas.
- QA sin errores en escritorio, móvil y `--reduced-motion` (comprueba que las teselas del mapa cargan).
