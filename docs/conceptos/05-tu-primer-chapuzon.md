# Propuesta 5 — "Tu primer chapuzón"

- **Carpeta:** `propuestas/05-tu-primer-chapuzon/` · `<html lang="es" data-propuesta="5">`
- **Por qué:** Diego escribió "Tu primer chapuzón" como frase de portada, imagina Aquareforma como "la piscina familiar de toda la vida", su web soñada tiene un simulador de presupuesto y lo más atrevido para él es el 3D. Tono muy cercano.

## Idea
La web te deja diseñar tu piscina tú mismo y ver su precio orientativo, y te guía en tu reforma como lo haría Diego por WhatsApp. Cercana, alegre y familiar, pero con precisión técnica. Es la más interactiva.

## Elemento firma
**Configurador 3D de piscina en tiempo real ("Diseña tu piscina").**
- three.js: vaso de piscina con agua (shader con cáusticas y reflejo), gresite con el color elegido, coronación (albardilla) y playa/solárium, en un entorno de jardín mediterráneo luminoso. Cámara orbital limitada.
- Controles: tipo (clásica de hormigón proyectado · desbordante · con cascada · con playa o solárium), largo (5–12 m), ancho (2,5–6 m), profundidad máxima (1,2–2,2 m), color de gresite (blanco, azul, turquesa, arena, gris grafito), coronación (piedra clara, piedra arena, madera técnica), extras (luces LED → **modo noche** con la piscina iluminada, escalera de obra, cascada, bomba de calor).
- La geometría se actualiza al momento. El agua desborda de verdad en la desbordante; la cascada cae; la playa es una rampa poco profunda.
- Panel con rango orientativo en vivo (modelo de precios compartido), lámina de agua en m², volumen aproximado en m³, plazo "unas 6 semanas, según tamaño y complejidad" y **"Pedir presupuesto con este diseño"** → WhatsApp con toda la configuración (+ alternativa email).
- Sin WebGL: el configurador sigue funcionando (precio y WhatsApp) con una ilustración estática.

## Segundo momento: "Del terreno al primer chapuzón" (historia con scroll)
La misma escena 3D se construye mientras bajas: replanteo → excavación → ferralla → hormigón proyectado → impermeabilización y gresite → coronación y depuración → llenado → primer chapuzón (salpicadura). Cada fase con una línea técnica y su paso del método. Cámara cinematográfica con GSAP ScrollTrigger. En móvil, versión simplificada; con movimiento reducido, fases como lista con imagen fija.

## Tercer elemento: asistente de reformas ("¿Qué reformamos?")
Para la otra mitad del negocio (reformas pesan lo mismo que piscinas): asistente paso a paso con estilo de conversación (burbujas, opciones en botones grandes, foto-hueco de Diego como avatar): ¿qué quieres reformar? (baño, cocina, vivienda completa, pintura y pladur, suelos, terraza y exteriores, otra cosa) → ¿cuántos m²? → ¿calidades? → ¿en qué zona? (lista de zonas) → ¿cuándo te gustaría empezar? → resumen con rango orientativo, plazo si existe, próximos pasos (visita, presupuesto en 24–48 h) y envío por WhatsApp. Botón "volver atrás" en cada paso.

## Secciones (orden sugerido)
Hero con la piscina 3D (titular "Tu primer chapuzón" + subtítulo con reformas y piscinas en Málaga; CTA "Diseña tu piscina" y "Reforma tu casa") · Configurador · Del terreno al primer chapuzón · ¿Qué reformamos? (asistente) · Servicios (los 8 + extras) · Obras + antes/después · Método (12 pasos) + garantías + papeles + pagos · Diego y el equipo ("Hacer los trabajos con excelencia") · Zonas · Preguntas frecuentes · Trabaja con nosotros · Contacto.

## Dirección visual
- Agua turquesa luminosa + blanco gresite + un acento alegre de "flotador" (amarillo sol), con Abismo para texto. Familiar y veraniega, nunca infantil.
- Tipografía redondeada y amable para títulos (con personalidad, distinta de las otras propuestas) + una sans clara para leer.
- Formas suaves y redondeadas con jerarquía (no el mismo radio en todo).

## Lo que la diferencia
Es la que se usa: configurador 3D + historia de obra + asistente. La 3 es 3D arquitectónico técnico; esta es 3D de piscina, cercano y lúdico.

## Criterios de aceptación
- Configurador fluido en escritorio, usable en móvil (controles debajo del 3D), con modo noche espectacular.
- La historia de construcción con scroll es clara y no se atasca.
- El asistente funciona de principio a fin, con teclado, y compone el WhatsApp correctamente.
- QA sin errores en escritorio, móvil y `--reduced-motion`.
