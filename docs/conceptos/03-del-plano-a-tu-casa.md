# Propuesta 3 — "Del plano a tu casa"

- **Carpeta:** `propuestas/03-del-plano-a-tu-casa/` · `<html lang="es" data-propuesta="3">`
- **Por qué:** Diego pidió tono "muy técnico" (5/5), le gustó "Obra sólida" (C), lo más atrevido para él es el 3D y su web soñada tendría un simulador de presupuesto. Esta propuesta reúne las tres cosas y transmite rigor: planos, medidas, calendario.

## Idea
La web como un proyecto técnico bien hecho. Empieza en plano y acaba en casa construida. Transmite que con Aquareforma todo está medido, calculado, calendarizado y por escrito.

## Elemento firma
**Modelo 3D interactivo (three.js) de una casa mediterránea con piscina que pasa de plano a obra terminada.**
- Modelado procedural con primitivas: volúmenes blancos de dos alturas, cubiertas planas y terraza, huecos de ventana con vidrio, porche, escalera exterior, piscina con agua (shader sencillo con reflejo/cáusticas), jardín con césped, alguna barandilla de vidrio. Estilo maqueta arquitectónica elegante, no juguete.
- **Modo plano:** fondo azul de plano con retícula, aristas blancas/cian (`EdgesGeometry`), cotas y anotaciones técnicas. **Modo obra terminada:** materiales, luz de sol de Málaga, sombras suaves, agua. La transición entre modos va con el scroll (o con un conmutador "Plano / Terminado" accesible), y es el gran momento de la web.
- Rotación limitada con arrastre (OrbitControls con límites) y **puntos interactivos** sobre el modelo: Cocina, Baño, Suelos, Fachada, Terraza y cubierta (impermeabilización), Instalaciones (fontanería y electricidad), Pladur y pintura, Piscina, Jardín (césped artificial, riego). Cada punto abre una ficha técnica: qué incluye, vocabulario de oficio, plazo (solo los reales; si no, "según tamaño y complejidad") y rango orientativo de la tabla. Los puntos también existen como lista accesible.
- Sin WebGL o con movimiento reducido: render estático (un fotograma) + la lista de fichas.

## Segundo momento: simulador de presupuesto técnico ("Calcula tu obra")
- Pasos: tipo de trabajo (baño, cocina, integral, pintura, pladur, falso techo, suelo porcelánico, tarima, impermeabilización, césped, aire acondicionado, piscina) → medidas (m², o largo × ancho × profundidad para piscina, con un mini plano acotado que se redibuja) → calidad (básica / media / alta) → extras (piscina: cascada, playa, LED, escalera, bomba de calor).
- Resultado en vivo: rango orientativo (modelo de precios compartido), plazo si existe, desglose visual ilustrativo y el texto obligatorio de "orientativo, IVA no incluido".
- "Enviar a Diego por WhatsApp" con todos los datos en el mensaje; alternativa por email.

## Tercer elemento: el método como diagrama de Gantt
Los 12 pasos como barras en un calendario, con selector "Baño (1–2 semanas)" / "Piscina (unas 6 semanas)": "Un responsable de obra fijo" recorre todo el proyecto, "Fotos de seguimiento" como hitos semanales, "Garantía 2 años" y "Posventa" saliendo del calendario. Diagrama ilustrativo (márcalo así).

## Detalles de oficio
- El pie como **cajetín de plano**: Proyecto: tu casa · Responsable de obra: Diego · Garantía: 2 años · Presupuesto: 24–48 h · Horario: L–S 8–18 h · Teléfono.
- "Papeles en regla" como ficha técnica (alta de autónomo, seguro de RC, prevención de riesgos laborales, factura con IVA, contrato por escrito) y formas de pago.

## Secciones (orden sugerido)
Hero con el modelo en plano + titular ("Tu casa, sin sorpresas", con la promesa "Tu proyecto entregado a tiempo") · Transición a terminado con los puntos de servicio · Servicios en ficha técnica (los 8 + extras) · Piscinas (tipos con mini-secciones técnicas: hormigón proyectado, desbordante, cascada o fuentes, playa o solárium; mantenimiento y reparación) · Simulador · Método en Gantt · Obras y antes/después (comparador) · Por qué Aquareforma + papeles · Zonas (lista técnica de cobertura) · Diego y el equipo · Preguntas frecuentes · Trabaja con nosotros · Contacto · Pie-cajetín.

## Dirección visual
- Paleta: azul de plano profundo (de Abismo/Piscina), líneas cian (Turquesa/Espuma), blanco, y un acento "rotulador" amarillo para cifras clave. Las secciones de contenido pueden ir en claro para leer bien; el plano es el hilo conductor.
- Tipografía: rotulación técnica — una sans condensada o de corte técnico para títulos y una monoespaciada **solo** para cotas y anotaciones (aquí está justificada por el tema).
- Retícula visible, cotas, flechas de cota: como recurso gráfico medido, no como decoración en todas partes.

## Lo que la diferencia
Es la racional y técnica: 3D arquitectónico + simulador + Gantt. Sin efectos de agua a pantalla completa (eso es la 1), sin bilingüe ni mapa protagonista (eso es la 4).

## Criterios de aceptación
- El modelo 3D se ve bien en las dos fases, va fluido en escritorio, carga diferida, y en móvil es usable (o una versión simplificada).
- Puntos interactivos con teclado y lista alternativa.
- El simulador calcula con el modelo compartido, formatea "5.800 €" y compone el WhatsApp correctamente.
- QA sin errores en escritorio, móvil y `--reduced-motion`.
