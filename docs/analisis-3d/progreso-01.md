# Diario · Propuesta 1 · «Bajo el agua»

Memoria entre etapas de la mejora 3D (rama `mejora-3d`). Lo escriben y lo leen los agentes que trabajan en
`01-bajo-el-agua/`. Antes de tocar nada: este diario, `docs/traspaso-3d.md` (§4, §5, §6 · Propuesta 1, §8),
`docs/analisis-3d/01-bajo-el-agua.md` y `docs/conceptos/01-bajo-el-agua.md`.

## Estado y siguiente paso

- **Etapa 1 de 4 (base, piscina trazada y óptica): en curso.**
- Siguiente paso: ver «Pendiente».

## Hecho por etapa

### Etapa 1 · Base, piscina trazada y óptica

- **Licencias del nivel 1 (`js/agua.js`), hecho.** Fuera la cáustica derivada de Shadertoy («Tileable Water
  Caustic», CC BY-NC-SA) y el hash `fract(p*vec2(..)); p += dot(p, p+..)`. En su lugar, código propio:
  - Azar: tabla de 256 × 256 × 4 bytes calculada en JS con el hash entero lowbias32 (dominio público) y
    leída como textura (WebGL1 no tiene enteros). También da el tramado (`uRuido` cambia cada fotograma).
  - Cáusticas por óptica: suma de 10 senos finos (λ de 60 a 270 px, amplitud ∝ λ^1,6, fases calculadas en
    la CPU con el tiempo y el scroll, así el shader solo ve coordenadas pequeñas) + las ondas de los toques
    con su hessiana analítica. Intensidad = 1/|det(I − D'·H)| evaluada en el punto de la superficie que
    alumbra cada punto del fondo (una iteración de punto fijo x = p + D'·∇h). Mezcla de una versión nítida
    y otra difuminada (halo). Dispersión RGB en escritorio. Se comparó con la proyección «hacia delante»
    (malla de rayos) en un prototipo numpy: la red de filamentos coincide.
  - `?t=7.3` / `?congelar` congelan también el nivel 1 (y main.js congela las orillas); `Agua.gota()` acepta
    un cuarto parámetro `t0` para capturar ondas a una edad fija.

## Decisiones

(en curso)

## Cómo capturar cada estado

(en curso)

## Coste y peso por nivel

(en curso)

## Pendiente

(en curso)

## Créditos de código

(en curso)

## Peticiones al coordinador

(ninguna todavía)
