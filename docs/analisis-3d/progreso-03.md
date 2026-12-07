# Diario · Propuesta 3 · «Del plano a tu casa»

Memoria entre etapas de la mejora 3D (rama `mejora-3d`). Lo escriben los agentes de cada etapa y lo leen los siguientes. Léelo entero antes de tocar `03-del-plano-a-tu-casa/`.

## Estado y siguiente paso

- **Etapa 1 de 4 (infraestructura, cielo, IBL, sombras y posproceso): en curso.**
- Hecho y funcionando: la escena vive en `js/maqueta.js` (script clásico, three 0.187 por `../assets/3d/importmap.js`, núcleo `aqf3d`), canvas opaco con el plano y el cielo dentro de WebGL, terreno opaco con niebla, IBL del HDRI «puresky» con suelo, sol medido con sombras suaves ajustadas, posproceso del núcleo (N8AO, bloom, SMAA, tono), niveles con gobernador, render bajo demanda y parámetros deterministas (`?etapa`, `?modo`, `?ficha`, `?hora`, `?t`).
- Siguiente paso: afinar el aspecto de la casa terminada (calima y tierra lejana), comparar AgX y Neutral, QA a 1440/390/movimiento reducido y completar este diario.

## Hecho por etapa

### Etapa 1 · Infraestructura, cielo, IBL, sombras y posproceso

(en curso)

## Decisiones

(se rellenan con argumentos a medida que se toman)

## Cómo capturar cada estado

(se rellena al terminar la infraestructura de parámetros)

## Coste y peso por nivel

(se rellena con la estimación de pases, render targets, triángulos y peso)

## Pendiente

(lo que pasa a las etapas siguientes)

## Créditos de código

(técnicas publicadas reimplementadas y código de terceros con licencia libre)

## Peticiones al coordinador

(lo que haga falta de lo compartido: núcleo, recursos, herramientas)
